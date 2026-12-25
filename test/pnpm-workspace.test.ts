import { synthSnapshot } from "projen/lib/util/synth";
import { describe, expect, it } from "vitest";
import {
    AwsCdkConstructLibraryProject,
    AwsCdkTypeScriptAppProject,
    JsiiProject,
    TypeScriptProject,
} from "../src/projects";

const common = {
    defaultReleaseBranch: "main",
    author: "Niko Virtala",
    authorAddress: "niko.virtala@hey.com",
    repositoryUrl: "https://github.com/test/test.git",
};

type WorkspaceYamlOptions = NonNullable<ConstructorParameters<typeof TypeScriptProject>[0]["pnpmOptions"]>;

const projectTypes: Record<string, (workspaceYamlOptions?: WorkspaceYamlOptions["workspaceYamlOptions"]) => string> = {
    TypeScriptProject: (workspaceYamlOptions) =>
        render(
            new TypeScriptProject({
                ...common,
                name: "test-ts",
                ...(workspaceYamlOptions && { pnpmOptions: { workspaceYamlOptions } }),
            }),
        ),
    JsiiProject: (workspaceYamlOptions) =>
        render(
            new JsiiProject({
                ...common,
                name: "test-jsii",
                ...(workspaceYamlOptions && { pnpmOptions: { workspaceYamlOptions } }),
            }),
        ),
    AwsCdkTypeScriptAppProject: (workspaceYamlOptions) =>
        render(
            new AwsCdkTypeScriptAppProject({
                ...common,
                name: "test-cdk-app",
                cdkVersion: "2.223.0",
                ...(workspaceYamlOptions && { pnpmOptions: { workspaceYamlOptions } }),
            }),
        ),
    AwsCdkConstructLibraryProject: (workspaceYamlOptions) =>
        render(
            new AwsCdkConstructLibraryProject({
                ...common,
                name: "test-cdk-lib",
                cdkVersion: "2.223.0",
                ...(workspaceYamlOptions && { pnpmOptions: { workspaceYamlOptions } }),
            }),
        ),
};

function render(project: Parameters<typeof synthSnapshot>[0]): string {
    return synthSnapshot(project)["pnpm-workspace.yaml"] as string;
}

describe.each(Object.entries(projectTypes))("%s pnpm-workspace.yaml", (_name, create) => {
    it("turns optimisticRepeatInstall off by default", () => {
        expect(create()).toMatch(/^optimisticRepeatInstall: false$/m);
    });

    it("keeps the default when workspaceYamlOptions sets other keys", () => {
        const yaml = create({ shamefullyHoist: true });
        expect(yaml).toMatch(/^shamefullyHoist: true$/m);
        expect(yaml).toMatch(/^optimisticRepeatInstall: false$/m);
        expect(yaml).toMatch(/^verifyDepsBeforeRun: false$/m);
    });

    it("lets an explicit optimisticRepeatInstall: true win", () => {
        const yaml = create({ optimisticRepeatInstall: true });
        expect(yaml).toMatch(/^optimisticRepeatInstall: true$/m);
        expect(yaml).not.toMatch(/optimisticRepeatInstall: false/);
    });
});
