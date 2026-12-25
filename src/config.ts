import { awscdk, cdk, github, javascript, type Component as ProjenComponent, typescript } from "projen";
import type { TypeScriptProjectOptions } from "projen/lib/typescript";
import { useAutoApproveOnPullRequest } from "./auto-approve";
import { addLicenseTitle, type LicenseCopyrightOptions } from "./license";
import { useMergifyAutoMerge } from "./mergify-auto-merge";
import { AwsCdkAppSampleCode } from "./native-typescript";
import { mergeAll } from "./utils";
import * as versions from "./versions.json";

export const defaults = {
    author: "Niko Virtala",
    authorAddress: "niko.virtala@hey.com",
    ...versions,
    get jsiiVersion() {
        return `~${this.typescriptVersion}`;
    },
} as const;

interface Component {
    component: new (project: never, options?: never) => ProjenComponent;
    enabled?: boolean;
    options?: unknown;
}

function configureProject(
    project:
        | awscdk.AwsCdkTypeScriptApp
        | awscdk.AwsCdkConstructLibrary
        | typescript.TypeScriptProject
        | cdk.JsiiProject,
) {
    const isEsModule =
        (project instanceof awscdk.AwsCdkTypeScriptApp || project instanceof typescript.TypeScriptProject) &&
        !(project instanceof cdk.JsiiProject) &&
        !(project instanceof awscdk.AwsCdkConstructLibrary);

    if (isEsModule) {
        project.package.addField("type", "module");
    }

    /* ES module projects run TypeScript with Node.js's type stripping. jsii libraries compile to
     * CommonJS, so they use tsx. */
    const runTypeScript = isEsModule ? "node" : `tsx --tsconfig ${project.tsconfigDev.file.path}`;

    project.deps.removeDependency("ts-node");
    if (!isEsModule) {
        project.addDevDeps("tsx");
    }
    project.defaultTask?.reset();
    project.defaultTask?.exec(`${runTypeScript} .projenrc.ts`);

    if (project instanceof awscdk.AwsCdkTypeScriptApp) {
        project.cdkConfig.json.addOverride("app", `node ${project.srcdir}/${project.appEntrypoint}`);
        new AwsCdkAppSampleCode(project);
    }

    project.vscode?.extensions.addRecommendations("biomejs.biome");
    project.vscode?.settings.addSettings({
        "editor.codeActionsOnSave": {
            "source.organizeImports.biome": "always",
        },
        "editor.defaultFormatter": "biomejs.biome",
        "editor.formatOnSave": true,
        "editor.tabSize": 4,
    });

    if (project instanceof cdk.JsiiProject || project instanceof awscdk.AwsCdkConstructLibrary) {
        project.package.addField("publishConfig", { access: "public" });
    }

    // remove once configured correctly to biome, mise and vitest components
    project.npmignore?.addPatterns("biome.jsonc", "mise.toml", "vitest.config.ts");
}

function injectComponents(
    project:
        | awscdk.AwsCdkTypeScriptApp
        | awscdk.AwsCdkConstructLibrary
        | typescript.TypeScriptProject
        | cdk.JsiiProject,
    components: Component[],
) {
    for (const { component, enabled, options } of components) {
        if (enabled ?? true) {
            new component(project as never, options as never);
        }
    }
}

export function applyDefaults(
    project:
        | awscdk.AwsCdkTypeScriptApp
        | awscdk.AwsCdkConstructLibrary
        | typescript.TypeScriptProject
        | cdk.JsiiProject,
    components: Component[],
    options: LicenseCopyrightOptions = {},
) {
    configureProject(project);
    useAutoApproveOnPullRequest(project);
    useMergifyAutoMerge(project);
    addLicenseTitle(project, project.package.license, options);
    injectComponents(project, components);
}

export const projectDefaultOptions = {
    defaultReleaseBranch: "main",
    minNodeVersion: defaults.minNodeVersion,
    autoApproveOptions: {
        secret: "GITHUB_TOKEN",
        allowedUsernames: ["nikovirtala"],
    },
    dependabot: false,
    depsUpgradeOptions: {
        workflowOptions: {
            labels: ["auto-approve", "auto-merge"],
        },
    },
    github: true,
    githubOptions: {
        mergify: true,
        /**
         * GitHub blocks `pull_request_target` by default in public repositories, which makes
         * the lint workflow end in `startup_failure`. Set `trigger` to
         * `github.PullRequestLintTrigger.PULL_REQUEST_TARGET` to opt back in.
         *
         * @see https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target
         */
        pullRequestLintOptions: {
            trigger: github.PullRequestLintTrigger.PULL_REQUEST,
        },
    },
    autoMerge: true,
    jest: false,
    eslint: false,
    prettier: false,
    biome: true,
    biomeOptions: {
        biomeConfig: {
            formatter: {
                indentStyle: javascript.biome_config.IndentStyle.SPACE,
                indentWidth: 4,
                lineWidth: 120,
                useEditorconfig: false,
            },
        },
        formatter: true,
        linter: true,
    },
    packageManager: javascript.NodePackageManager.PNPM,
    pnpmVersion: "12.16.1",
    /**
     * pnpm 11 only reads auth and registry settings from `.npmrc`, everything else
     * has to live in `pnpm-workspace.yaml`.
     *
     * `minimumReleaseAge` defaults to 1440 minutes in pnpm 11. That cooldown makes
     * pnpm record unavoidable exceptions in `minimumReleaseAgeExclude`, which projen
     * regenerates away on the next synth, so the dependency upgrade workflow would
     * keep flip-flopping this file. Set it explicitly to opt out.
     *
     * @see https://pnpm.io/migration
     * @see https://pnpm.io/settings/dependency-resolution#minimumreleaseage
     */
    pnpmOptions: {
        workspaceYamlOptions: {
            nodeLinker: "hoisted",
            minimumReleaseAge: 0,
            /**
             * pnpm blocks dependency install scripts by default and, since pnpm 11, fails
             * the install when any are ignored. esbuild links its platform binary in a
             * postinstall script and is pulled in by vitest, so allow it. `allowBuilds`
             * replaces the `allowScripts` project option, which still renders the
             * `onlyBuiltDependencies` key that pnpm 11 no longer reads.
             */
            allowBuilds: { esbuild: true },
            /**
             * pnpm 11 defaults `verifyDepsBeforeRun` to `install`, so `pnpm exec` and
             * `pnpm run` install before running. projen resolves the task `PATH` with
             * `$(pnpm -c exec ...)`, which re-enters `pnpm install` while an install is
             * already running and deadlocks on the store lock. projen orchestrates the
             * installs itself, so turn the check off.
             *
             * @see https://pnpm.io/settings/build#verifydepsbeforerun
             */
            verifyDepsBeforeRun: javascript.PnpmWorkspaceYamlSchemaVerifyDepsBeforeRun.fromBoolean(false),
            /**
             * `projen upgrade` runs `pnpm update`, which raises specifiers in both `package.json`
             * and `pnpm-lock.yaml`. The synth after it writes `package.json` back to projen's own
             * ranges, and projen then runs `pnpm i --no-frozen-lockfile`. With the default
             * `optimisticRepeatInstall: true` pnpm answers "Already up to date" from its workspace
             * state and skips that install, so the lockfile keeps the raised specifiers. The upgrade
             * pull request still builds, and the next `pnpm i --frozen-lockfile` fails with
             * `ERR_PNPM_OUTDATED_LOCKFILE`. Turning the shortcut off makes the install reconcile
             * the lockfile.
             *
             * @see https://pnpm.io/settings#optimisticrepeatinstall
             */
            optimisticRepeatInstall: false,
        },
    },
    projenrcTs: true,
    typescriptVersion: defaults.typescriptVersion,
    /**
     * jsii validates the compile tsconfig against its "strict" rule set, so it may
     * only carry options jsii accepts. Everything else belongs to `tsconfigDev`,
     * which projen renders as the type-check only config extending this one.
     */
    tsconfig: {
        compilerOptions: {
            alwaysStrict: true,
            declaration: true,
            esModuleInterop: true,
            experimentalDecorators: true,
            inlineSourceMap: true,
            inlineSources: true,
            isolatedModules: true,
            noFallthroughCasesInSwitch: true,
            noImplicitAny: true,
            noImplicitReturns: true,
            noImplicitThis: true,
            noUnusedLocals: true,
            noUnusedParameters: true,
            resolveJsonModule: true,
            strict: true,
            strictNullChecks: true,
            strictPropertyInitialization: true,
        },
    },
    tsconfigDev: {
        compilerOptions: {
            allowSyntheticDefaultImports: true,
            noImplicitOverride: true,
        },
    },
} satisfies Partial<TypeScriptProjectOptions>;

const esModuleTsconfigOptions = {
    tsconfig: {
        compilerOptions: {
            allowImportingTsExtensions: true,
            /**
             * Only allow TypeScript syntax that Node.js can strip (no enums, namespaces with
             * values or parameter properties), and require type-only imports to be marked as
             * such, so that the code also runs with Node.js's native TypeScript support.
             *
             * @see https://nodejs.org/api/typescript.html#type-stripping
             */
            erasableSyntaxOnly: true,
            verbatimModuleSyntax: true,
            lib: ["esnext"],
            module: "nodenext",
            moduleResolution: javascript.TypeScriptModuleResolution.NODE_NEXT,
            noEmit: true,
            target: "esnext",
        },
    },
} satisfies Partial<TypeScriptProjectOptions>;

const publishableProjectDefaultOptions = {
    author: defaults.author,
    authorAddress: defaults.authorAddress,
    npmTrustedPublishing: true,
} satisfies Partial<cdk.JsiiProjectOptions>;

const cdkDefaultVersionOptions = {
    cdkVersion: defaults.cdkVersion,
    constructsVersion: defaults.constructsVersion,
} satisfies Partial<awscdk.AwsCdkConstructLibraryOptions>;

export const defaultOptions = {
    typescript: {
        TypeScriptProject: mergeAll<typescript.TypeScriptProjectOptions>(
            projectDefaultOptions,
            esModuleTsconfigOptions,
        ),
    },
    cdk: {
        JsiiProject: mergeAll<cdk.JsiiProjectOptions>(projectDefaultOptions, publishableProjectDefaultOptions, {
            jsiiVersion: defaults.jsiiVersion,
        }),
    },
    awscdk: {
        AwsCdkTypeScriptApp: mergeAll<awscdk.AwsCdkTypeScriptAppOptions>(
            projectDefaultOptions,
            esModuleTsconfigOptions,
            cdkDefaultVersionOptions,
        ),
        AwsCdkConstructLibrary: mergeAll<awscdk.AwsCdkConstructLibraryOptions>(
            projectDefaultOptions,
            publishableProjectDefaultOptions,
            cdkDefaultVersionOptions,
        ),
    },
};
