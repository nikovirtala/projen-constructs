import { Project } from "projen";
import { synthSnapshot } from "projen/lib/util/synth";
import { expect, it } from "vitest";
import { Homebrew } from "../../src/components";

it("creates Brewfile with packages", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["jq", "yq"] });
    const snapshot = synthSnapshot(project);
    expect(snapshot.Brewfile).toContain('brew "jq"');
    expect(snapshot.Brewfile).toContain('brew "yq"');
});

it("addPackage adds to Brewfile", () => {
    const project = new Project({ name: "test" });
    const homebrew = new Homebrew(project);
    homebrew.addPackage("gh");
    const snapshot = synthSnapshot(project);
    expect(snapshot.Brewfile).toContain('brew "gh"');
});

it("creates install:homebrew and homebrew:bundle tasks", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["jq"] });
    const snapshot = synthSnapshot(project);
    const tasks = snapshot[".projen/tasks.json"];

    expect(tasks.tasks["install:homebrew"]).toBeDefined();
    expect(tasks.tasks["homebrew:bundle"]).toBeDefined();
});

it("creates brew tasks that can be spawned", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["jq"] });

    const brewInstallTask = project.tasks.tryFind("install:homebrew");
    const brewBundleTask = project.tasks.tryFind("homebrew:bundle");

    expect(brewInstallTask).toBeDefined();
    expect(brewBundleTask).toBeDefined();
    expect(brewInstallTask?.steps.find((s) => s.exec)?.exec).toContain("brew");
    expect(brewBundleTask?.steps[0].exec).toContain("brew bundle");
});

it("default task spawns install:homebrew which spawns homebrew:bundle", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["jq"] });

    const defaultSteps = project.defaultTask?.steps ?? [];
    const brewInstallIndex = defaultSteps.findIndex((s) => s.spawn === "install:homebrew");
    expect(brewInstallIndex).toBeGreaterThanOrEqual(0);

    const brewInstallTask = project.tasks.tryFind("install:homebrew");
    const brewInstallSteps = brewInstallTask?.steps ?? [];
    const brewBundleIndex = brewInstallSteps.findIndex((s) => s.spawn === "homebrew:bundle");
    expect(brewBundleIndex).toBeGreaterThanOrEqual(0);
});

it("automatically adds tap for third-party formulas", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["clojure/tools/clojure"] });
    const snapshot = synthSnapshot(project);
    expect(snapshot.Brewfile).toContain('tap "clojure/tools"');
    expect(snapshot.Brewfile).toContain('brew "clojure/tools/clojure"');
});

it("adds multiple taps for multiple third-party formulas", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, {
        packages: ["clojure/tools/clojure", "homebrew/cask/docker", "jq"],
    });
    const snapshot = synthSnapshot(project);
    expect(snapshot.Brewfile).toContain('tap "clojure/tools"');
    expect(snapshot.Brewfile).toContain('tap "homebrew/cask"');
    expect(snapshot.Brewfile).toContain('brew "clojure/tools/clojure"');
    expect(snapshot.Brewfile).toContain('brew "homebrew/cask/docker"');
    expect(snapshot.Brewfile).toContain('brew "jq"');
});

it("does not duplicate taps for formulas from same tap", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, {
        packages: ["clojure/tools/clojure", "clojure/tools/clj-kondo"],
    });
    const snapshot = synthSnapshot(project);
    const tapMatches = snapshot.Brewfile.match(/tap "clojure\/tools"/g);
    expect(tapMatches).toHaveLength(1);
});

it("sorts taps and packages alphabetically", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, {
        packages: ["zsh", "aws/tap/aws-sam-cli", "jq"],
    });
    const snapshot = synthSnapshot(project);
    const lines = snapshot.Brewfile.split("\n").filter((line: string) => line.trim());
    expect(lines[0]).toBe('tap "aws/tap"');
    expect(lines[1]).toBe('brew "aws/tap/aws-sam-cli", trusted: true');
    expect(lines[2]).toBe('brew "jq"');
    expect(lines[3]).toBe('brew "zsh"');
});

it("trusts formulae from non-official taps, not the taps", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["cargo-lambda/tap/cargo-lambda", "zig"] });
    const lines = synthSnapshot(project)
        .Brewfile.split("\n")
        .filter((line: string) => line.trim());

    expect(lines).toEqual([
        'tap "cargo-lambda/tap"',
        'brew "cargo-lambda/tap/cargo-lambda", trusted: true',
        'brew "zig"',
    ]);
});

it("doesn't mark formulae from official taps as trusted", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["homebrew/cask/docker"] });
    const lines = synthSnapshot(project)
        .Brewfile.split("\n")
        .filter((line: string) => line.trim());

    expect(lines).toEqual(['tap "homebrew/cask"', 'brew "homebrew/cask/docker"']);
});

it("adds no tap for a name that isn't fully qualified", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["user/formula"] });
    const lines = synthSnapshot(project)
        .Brewfile.split("\n")
        .filter((line: string) => line.trim());

    expect(lines).toEqual(['brew "user/formula"']);
});

it("install:homebrew skips the install and the bundle as root, and says so", () => {
    const project = new Project({ name: "test" });
    new Homebrew(project, { packages: ["jq"] });

    const steps = project.tasks.tryFind("install:homebrew")?.steps ?? [];
    const notice = steps.find((s) => s.say !== undefined);
    const install = steps.find((s) => s.exec?.includes("Homebrew/install"));
    const bundle = steps.find((s) => s.spawn === "homebrew:bundle");

    expect(notice?.condition).toBe('[ "$(id -u)" = 0 ]');
    expect(install?.condition).toBe('[ "$(id -u)" != 0 ]');
    expect(bundle?.condition).toBe('[ "$(id -u)" != 0 ]');
});
