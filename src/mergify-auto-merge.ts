import { github, type Project } from "projen";

/**
 * Adds Mergify's Auto-Merge to the generated `.mergify.yml`:
 *
 * ```yaml
 * merge_protections_settings:
 *   auto_merge_conditions: true
 * ```
 *
 * projen's `AutoMerge` queues a pull request with a `pull_request_rules` entry. That section
 * (Workflow Automation) is sunset, and Mergify has stopped running it for some repositories:
 * approved, green pull requests stop at "Merge queue is ready" and wait for a click. Auto-Merge
 * replaces the rule. With the merge queue on, `true` queues a pull request once the queue rule's
 * `queue_conditions` pass. projen fills those with the same conditions as its rule (an approval,
 * no `do-not-merge` label, the build checks), so what may merge does not change. No
 * `merge_protections` rules are needed for that.
 *
 * Auto-Merge only works in repositories where Merge Protections are turned on in Mergify. The
 * `pull_request_rules` entry stays for the repositories where it still runs. Both ask Mergify to
 * queue the same pull request, and queueing a pull request that is already queued is refused
 * (`PULL_REQUEST_ALREADY_QUEUED`), so it is not queued twice.
 *
 * The change is an override on the public `YamlFile`, applied when the file is synthesized.
 *
 * Remove this module once projen generates `merge_protections_settings` itself, and projen's
 * rule once Mergify removes Workflow Automation on 31 December 2027.
 *
 * @see https://docs.mergify.com/merge-protections/auto-merge
 * @see https://docs.mergify.com/merge-protections/setup
 * @see https://docs.mergify.com/changelog/2026-12-16-workflow-automation-is-sunset/
 *
 * Does nothing without a GitHub component, without Mergify, or with `autoMerge` off.
 */
export function useMergifyAutoMerge(project: Project): void {
    // projen's `AutoMerge` component is what puts the queue rule and the pull request rule in the
    // file; a project without it, or one that does not use Mergify, must not get the setting.
    const autoMerge = project.components.some((component) => component instanceof github.AutoMerge);
    const file = github.GitHub.of(project)?.mergify ? project.tryFindObjectFile(".mergify.yml") : undefined;
    if (!autoMerge || !file) {
        return;
    }
    file.addOverride("merge_protections_settings", { auto_merge_conditions: true });
}
