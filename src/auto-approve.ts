import { github, type Project } from "projen";

/**
 * The event types projen's `AutoApprove` triggers on. projen does not expose them, so
 * they are written out here. `test/workflow-triggers.test.ts` checks that the generated
 * workflow still has exactly these types.
 */
const EVENT_TYPES = ["labeled", "opened", "synchronize", "reopened", "ready_for_review"];

/**
 * Moves the generated `auto-approve` workflow from `pull_request_target` to `pull_request`,
 * keeping projen's job condition and permissions.
 *
 * GitHub blocks `pull_request_target` by default in public repositories, so every run of
 * the workflow ends in `startup_failure` and nothing approves the upgrade pull requests.
 * `pull_request` gives the job's `pull-requests: write` to pull requests from a branch of
 * the same repository, which is where the upgrade pull requests come from. Pull requests
 * from forks get a read-only token and are not approved.
 *
 * The change is made with overrides on the public `GithubWorkflow.file`. They apply when the
 * file is synthesized, so they replace the event whatever projen generates: nothing fails if
 * projen no longer emits `pull_request_target`, and the event types written above win over
 * projen's.
 *
 * Remove this once projen offers a trigger option for `AutoApprove`.
 *
 * @see https://github.com/projen/projen/issues/5118
 * @see https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target
 *
 * Does nothing without a GitHub component or an `auto-approve` workflow.
 */
export function useAutoApproveOnPullRequest(project: Project): void {
    const file = github.GitHub.of(project)?.tryFindWorkflow("auto-approve")?.file;
    if (!file) {
        return;
    }
    file.addDeletionOverride("on.pull_request_target");
    file.addOverride("on.pull_request", { types: EVENT_TYPES });
}
