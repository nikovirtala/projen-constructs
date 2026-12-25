import { github } from "projen";
import { synthSnapshot } from "projen/lib/util/synth";
import { describe, expect, it } from "vitest";
import { parse } from "yaml";
import { useAutoApproveOnPullRequest } from "../src/auto-approve";
import {
    AwsCdkConstructLibraryProject,
    AwsCdkTypeScriptAppProject,
    JsiiProject,
    TypeScriptProject,
} from "../src/projects";

const EVENT_TYPES = ["labeled", "opened", "synchronize", "reopened", "ready_for_review"];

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
type Workflow = any;

/** Every generated workflow file, parsed from YAML, keyed by file path. */
function workflows(snapshot: Record<string, unknown>): Record<string, Workflow> {
    return Object.fromEntries(
        Object.entries(snapshot)
            .filter(([file]) => file.startsWith(".github/workflows/"))
            .map(([file, content]) => [file, parse(content as string)]),
    );
}

/** The event names a workflow is triggered by. */
const eventsOf = (workflow: Workflow): string[] =>
    typeof workflow.on === "string"
        ? [workflow.on]
        : Array.isArray(workflow.on)
          ? workflow.on
          : Object.keys(workflow.on ?? {});

describe.each(Object.entries(projectTypes))("%s workflows", (_name, create) => {
    const snapshot = synthSnapshot(create());
    const all = workflows(snapshot);

    it("generates workflows", () => {
        expect(Object.keys(all)).toEqual(
            expect.arrayContaining([
                ".github/workflows/auto-approve.yml",
                ".github/workflows/pull-request-lint.yml",
                ".github/workflows/build.yml",
            ]),
        );
    });

    it("has no workflow triggered by pull_request_target", () => {
        for (const [file, workflow] of Object.entries(all)) {
            expect(typeof workflow, file).toBe("object");
            expect(eventsOf(workflow), file).not.toContain("pull_request_target");
        }
    });

    it("runs auto-approve on pull_request with projen's event types", () => {
        const workflow = all[".github/workflows/auto-approve.yml"];
        expect(Object.keys(workflow.on)).toEqual(["pull_request"]);
        expect(workflow.on.pull_request.types).toEqual(EVENT_TYPES);
    });

    it("keeps the condition and permissions of the approve job", () => {
        const job = all[".github/workflows/auto-approve.yml"].jobs.approve;
        expect(job.permissions).toEqual({ "pull-requests": "write" });
        expect(job.if).toBe(
            "contains(github.event.pull_request.labels.*.name, 'auto-approve') && (github.event.pull_request.user.login == 'nikovirtala')",
        );
    });

    it("runs pull-request-lint on pull_request", () => {
        const workflow = all[".github/workflows/pull-request-lint.yml"];
        expect(Object.keys(workflow.on).sort()).toEqual(["merge_group", "pull_request"]);
        expect(workflow.on.pull_request.types).toEqual(expect.arrayContaining(["opened", "edited"]));
    });
});

describe("pull_request override", () => {
    it("leaves the project alone without an auto-approve workflow", () => {
        // deepMerge keeps a default for an `undefined` option, so disable the default with `null`
        const project = projectTypes.TypeScriptProject({ autoApproveOptions: null, autoMerge: false });
        const all = workflows(synthSnapshot(project));
        expect(Object.keys(all)).not.toContain(".github/workflows/auto-approve.yml");
        expect(Object.keys(all)).toContain(".github/workflows/pull-request-lint.yml");
    });

    it("does nothing without a GitHub component", () => {
        const all = workflows(synthSnapshot(projectTypes.TypeScriptProject({ github: false })));
        expect(Object.keys(all)).toEqual([]);
    });

    it("keeps the pull_request trigger when pullRequestLintOptions has no trigger", () => {
        const all = workflows(
            synthSnapshot(
                projectTypes.TypeScriptProject({
                    githubOptions: { pullRequestLintOptions: { semanticTitleOptions: { types: ["feat", "fix"] } } },
                }),
            ),
        );
        expect(Object.keys(all[".github/workflows/pull-request-lint.yml"].on)).toContain("pull_request");
        expect(eventsOf(all[".github/workflows/pull-request-lint.yml"])).not.toContain("pull_request_target");
    });

    it("keeps the pull_request trigger when githubOptions sets other options", () => {
        const all = workflows(synthSnapshot(projectTypes.TypeScriptProject({ githubOptions: { mergify: false } })));
        expect(eventsOf(all[".github/workflows/pull-request-lint.yml"])).toContain("pull_request");
    });

    it("honours an explicit pull_request_target trigger for the lint", () => {
        const all = workflows(
            synthSnapshot(
                projectTypes.TypeScriptProject({
                    githubOptions: {
                        pullRequestLintOptions: { trigger: github.PullRequestLintTrigger.PULL_REQUEST_TARGET },
                    },
                }),
            ),
        );
        expect(eventsOf(all[".github/workflows/pull-request-lint.yml"])).toContain("pull_request_target");
        expect(eventsOf(all[".github/workflows/auto-approve.yml"])).toEqual(["pull_request"]);
    });

    it("does not break when the workflow is already on pull_request", () => {
        const project = projectTypes.TypeScriptProject();
        useAutoApproveOnPullRequest(project);
        useAutoApproveOnPullRequest(project);
        const all = workflows(synthSnapshot(project));
        expect(Object.keys(all[".github/workflows/auto-approve.yml"].on)).toEqual(["pull_request"]);
    });
});
