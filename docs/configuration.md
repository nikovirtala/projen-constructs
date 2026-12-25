# Configuration

This page covers the configuration that `@nikovirtala/projen-constructs` applies to generated
projects: package manager settings, the TypeScript configs, native TypeScript execution, and how
you override any of it.

## Standard configuration

Every project type ships with the same opinionated defaults:

<!-- generated:version-table-start -->
- **Author**: Niko Virtala (niko.virtala@hey.com)
- **Default release branch**: main
- **Package manager**: pnpm 12.16.1
- **Node version**: 26.13.1
- **TypeScript**: 6.0.3
- **CDK version**: 2.277.0 (for CDK projects)
- **JSII version**: ~6.0.3 (for JSII projects)
<!-- generated:version-table-end -->

The AWS CDK, Node.js and TypeScript versions live in `src/versions.json` and are refreshed by the
`update-versions` task, which the dependency upgrade workflow runs.

## pnpm

pnpm reads its settings from `pnpm-workspace.yaml`, not `.npmrc`, since pnpm 11. Generated projects
get:

| Setting                | Value             | Reason                                                                                                       |
| ---------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------ |
| `nodeLinker`           | `hoisted`         | jsii tooling resolves dependencies from a flat `node_modules`                                                |
| `allowBuilds`          | `esbuild: true`   | esbuild links its platform binary in a postinstall script, and pnpm 11 fails an install with ignored builds   |
| `verifyDepsBeforeRun`  | `false`           | projen resolves the task `PATH` with `$(pnpm -c exec ...)`, which otherwise re-enters `pnpm install` and deadlocks |
| `minimumReleaseAge`    | `0`              | the pnpm 11 default of 1440 minutes makes pnpm write `minimumReleaseAgeExclude` entries into this generated file |
| `optimisticRepeatInstall` | `false`        | with the default, pnpm skips the install that follows `projen upgrade` and leaves `pnpm-lock.yaml` with specifiers that `package.json` no longer has, so the next `pnpm i --frozen-lockfile` fails with `ERR_PNPM_OUTDATED_LOCKFILE` |

A project that sets its own `pnpmOptions.workspaceYamlOptions` keeps these defaults for every key it does not
set. Setting `optimisticRepeatInstall: true` there turns the shortcut back on; see
[pnpm's setting reference](https://pnpm.io/settings#optimisticrepeatinstall).

## TypeScript configuration

Projen renders three configs, and you should not edit any of them directly:

- `tsconfig.json` compiles `src` to `lib`. For JSII projects, jsii validates it against its `strict`
  rule set, so it only carries compiler options jsii accepts.
- `test/tsconfig.json` extends it and is type-check only. This is the config Vitest type checking and
  the editor use, and the one `tsconfigDev` points at.
- `projenrc/tsconfig.json` covers `.projenrc.ts`.

## Native TypeScript

TypeScript and AWS CDK app projects run TypeScript with Node.js's built-in
[type stripping](https://nodejs.org/api/typescript.html#type-stripping) instead of `tsx` or
`ts-node`: the default task is `node .projenrc.ts`, and the cdk.json `app` is `node src/main.ts`.
Their `tsconfig.json` sets `erasableSyntaxOnly` and `verbatimModuleSyntax`, so `tsc` reports code
that Node.js cannot run before Node.js does.

Code in these projects must therefore:

- only use syntax that can be stripped: no `enum`s (use an `as const` object), no namespaces with
  values, and no constructor parameter properties
- mark type-only imports with `type` (Biome's `useImportType` fixes these)
- import relative files with their `.ts` extension, and never import a directory
- use Node.js [subpath imports](https://nodejs.org/api/packages.html#subpath-imports)
  (`#stacks` in `package.json` `imports`) instead of tsconfig `paths`, which Node.js does not read
- import packages without an `exports` map either from the package root or with an explicit file,
  e.g. `projen/lib/component.js` rather than `projen/lib/component`

Lambda handlers bundled by esbuild and tests run by Vitest are not run by Node.js directly, but the
same compiler options apply to them.

JSII and AWS CDK construct library projects keep using `tsx`, because jsii compiles to CommonJS, and
their `.projenrc.ts` often imports their own `src`.

When you start a new project by hand, make sure `package.json` has `"type": "module"` before the
first `node .projenrc.ts`: `npm init` writes `"type": "commonjs"`, which makes Node.js reject the
`import` statements in `.projenrc.ts`.

## GitHub workflows

GitHub blocks the `pull_request_target` event by default in public repositories
([docs](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target)).
projen's `auto-approve` and `pull-request-lint` workflows use it, so their runs end in
`startup_failure`, upgrade pull requests never get the approval Mergify waits for, and they pile up.
Generated projects therefore run both workflows on `pull_request`, with projen's event types
(`labeled`, `opened`, `synchronize`, `reopened`, `ready_for_review`; the lint also runs on `edited`).
The job condition (the `auto-approve` label and the allowed user) and the job permission
(`pull-requests: write`) stay as projen generates them.

- **Auto-approve** only approves pull requests from a branch of the same repository, such as the
  dependency upgrade pull requests, because only there does `pull_request` give the job its
  `pull-requests: write` token. On pull requests from forks the token is read-only, so they are not
  auto-approved. projen has no trigger option for `AutoApprove` yet
  ([projen#5118](https://github.com/projen/projen/issues/5118)), so the library rewrites the
  generated event. Remove that once projen has the option.
- **Pull request lint** uses projen's `trigger` option. To use another trigger, set it yourself:

  ```typescript
  import { TypeScriptProject } from "@nikovirtala/projen-constructs";
  import { github } from "projen";

  const project = new TypeScriptProject({
    name: "my-project",
    defaultReleaseBranch: "main",
    githubOptions: {
      pullRequestLintOptions: {
        trigger: github.PullRequestLintTrigger.PULL_REQUEST_TARGET,
      },
    },
  });
  ```

  Other `githubOptions` and `pullRequestLintOptions` you pass keep the `pull_request` default.

`pull_request` runs the workflow file from the pull request's merge commit, so existing projects get
the new trigger with their next regenerated pull request, for example the nightly dependency upgrade.

## Merging upgrade pull requests

Dependency upgrade pull requests merge without a click:

1. The upgrade workflow opens a pull request with the `auto-approve` and `auto-merge` labels, using the
   `PROJEN_GITHUB_TOKEN` secret so that its checks run.
2. The `auto-approve` workflow approves it (see [GitHub workflows](#github-workflows)).
3. Mergify queues it once the queue rule's `queue_conditions` in `.mergify.yml` pass: one approval, no
   `do-not-merge` label, and the build checks (`build`, plus `package-js` for projects with a package job).
   `merge_protections_settings.auto_merge_conditions: true` makes Mergify's
   [Auto-Merge](https://docs.mergify.com/merge-protections/auto-merge) do this. With the merge queue on it
   needs no `merge_protections` rules.
4. The merge queue merges it with a squash, using the pull request title and body.

projen's `pull_request_rules` entry, which queues the same pull requests, stays in `.mergify.yml`. Mergify
has [sunset](https://docs.mergify.com/changelog/2026-12-16-workflow-automation-is-sunset/) that section and
removes it on 31 December 2027, and it no longer runs in some repositories. A pull request that both
ask Mergify to queue is queued once: Mergify refuses to queue one that
[is already queued](https://docs.mergify.com/commands/queue/). The library drops the entry and the setting's
module once projen generates `merge_protections_settings` itself.

Outside the code, the repository needs:

- the `PROJEN_GITHUB_TOKEN` secret, a token that can open pull requests and trigger workflows
- **Allow GitHub Actions to create and approve pull requests** turned on in the repository's Actions settings
- the [Mergify GitHub App](https://docs.mergify.com/integrations/github) installed with access to the repository
- Merge Protections turned on for the repository in Mergify. Auto-Merge does nothing without it. Mergify's
  [setup guide](https://docs.mergify.com/merge-protections/setup) says where: in the
  [Mergify dashboard](https://dashboard.mergify.com), go to **Merge Protections**, select the repository and
  activate the product.

Projects built on plain projen types, not on this library's project types, set it in their own `.projenrc.ts`:

```typescript
project.tryFindObjectFile(".mergify.yml")?.addOverride("merge_protections_settings", {
  auto_merge_conditions: true,
});
```

## Customization

Override any option by passing it to the constructor:

```typescript
import { JsiiProject } from "@nikovirtala/projen-constructs";

const project = new JsiiProject({
  name: "my-project",
  author: "Custom Author",
  authorAddress: "custom@example.com",
  repositoryUrl: "https://github.com/nikovirtala/my-project.git",
  minNodeVersion: "26.0.0",
  mise: false,
  vitest: false,
  tsconfig: {
    compilerOptions: {
      noUnusedLocals: false,
    },
  },
  biomeOptions: {
    biomeConfig: {
      formatter: {
        lineWidth: 100,
      },
    },
  },
});

project.synth();
```

Every component is exposed as an enable flag (`mise`, `vitest`, ...) plus an options property
(`miseOptions`, `vitestOptions`, ...).
