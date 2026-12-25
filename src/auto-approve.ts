import { github, type Project } from "projen";

/**
 * The part of projen's `GithubWorkflow` this module reaches into. projen keeps the
 * triggers in a private `events` map and only offers `on()`, which merges one level
 * deep, so there is no public way to replace one event with another.
 */
interface WorkflowWithEvents {
    readonly events?: Record<string, unknown>;
}

/**
 * Moves the generated `auto-approve` workflow from `pull_request_target` to `pull_request`,
 * keeping projen's event types, job condition and permissions.
 *
 * GitHub blocks `pull_request_target` by default in public repositories, so every run of
 * the workflow ends in `startup_failure` and nothing approves the upgrade pull requests.
 * `pull_request` gives the job's `pull-requests: write` to pull requests from a branch of
 * the same repository, which is where the upgrade pull requests come from. Pull requests
 * from forks get a read-only token and are not approved.
 *
 * Remove this once projen offers a trigger option for `AutoApprove`.
 *
 * @see https://github.com/projen/projen/issues/5118
 * @see https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target
 *
 * Does nothing without a GitHub component or an `auto-approve` workflow, and when projen
 * no longer triggers the workflow on `pull_request_target`.
 */
export function useAutoApproveOnPullRequest(project: Project): void {
    const workflow = github.GitHub.of(project)?.tryFindWorkflow("auto-approve");
    const events = (workflow as unknown as WorkflowWithEvents | undefined)?.events;
    const types = events?.pullRequestTarget;
    if (!workflow || !events || types === undefined) {
        return;
    }
    delete events.pullRequestTarget;
    workflow.on({ pullRequest: types as github.workflows.PullRequestOptions });
}
