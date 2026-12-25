import { synthSnapshot } from "projen/lib/util/synth";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import {
    AwsCdkConstructLibraryProject,
    AwsCdkTypeScriptAppProject,
    JsiiProject,
    TypeScriptProject,
} from "../src/projects";

const common = { defaultReleaseBranch: "main" };
const library = {
    ...common,
    author: "Niko Virtala",
    authorAddress: "niko.virtala@hey.com",
    repositoryUrl: "https://github.com/test/test.git",
};

const projectTypes = {
    TypeScriptProject: (options = {}) => new TypeScriptProject({ name: "test", ...common, ...options }),
    JsiiProject: (options = {}) => new JsiiProject({ name: "test", ...library, ...options }),
    AwsCdkTypeScriptAppProject: (options = {}) =>
        new AwsCdkTypeScriptAppProject({ name: "test", ...common, cdkVersion: "2.223.0", ...options }),
    AwsCdkConstructLibraryProject: (options = {}) =>
        new AwsCdkConstructLibraryProject({ name: "test", ...library, cdkVersion: "2.223.0", ...options }),
};

// biome-ignore lint/suspicious/noExplicitAny: parsed YAML
const mergify = (project: any): any => {
    const content = synthSnapshot(project)[".mergify.yml"];
    return content === undefined ? undefined : parse(content as string);
};

describe.each(Object.entries(projectTypes))("%s .mergify.yml", (_name, create) => {
    const config = mergify(create());

    it("turns on Auto-Merge", () => {
        expect(config.merge_protections_settings).toEqual({ auto_merge_conditions: true });
    });

    it("keeps the approval, label and build conditions of the queue rule", () => {
        const queue = config.queue_rules.find((rule: { name: string }) => rule.name === "default");
        expect(queue.queue_conditions).toEqual(
            expect.arrayContaining(["#approved-reviews-by>=1", "-label~=(do-not-merge)", "check-success=build"]),
        );
    });

    it("keeps projen's pull_request_rules entry", () => {
        expect(config.pull_request_rules).toHaveLength(1);
        expect(config.pull_request_rules[0].actions).toEqual({ queue: { name: "default" } });
    });
});

describe("Mergify Auto-Merge setting", () => {
    it("is not generated with autoMerge off", () => {
        const config = mergify(projectTypes.TypeScriptProject({ autoMerge: false }));
        expect(config?.merge_protections_settings).toBeUndefined();
    });

    it("is not generated with autoMerge off when other rules fill the file", () => {
        const project = projectTypes.TypeScriptProject({ autoMerge: false });
        project.github?.mergify?.addRule({ name: "other", actions: {}, conditions: ["label=other"] });
        expect(mergify(project)?.merge_protections_settings).toBeUndefined();
    });

    it("is not generated without Mergify", () => {
        const config = mergify(projectTypes.TypeScriptProject({ githubOptions: { mergify: false }, autoMerge: false }));
        expect(config).toBeUndefined();
    });

    it("is not generated without a GitHub component", () => {
        expect(mergify(projectTypes.TypeScriptProject({ github: false, autoMerge: false }))).toBeUndefined();
    });
});
