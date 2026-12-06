import { synthSnapshot } from "projen/lib/util/synth";
import { describe, expect, it } from "vitest";
import packageJson from "../package.json";
import { defaults, TypeScriptProject } from "../src/";

describe("applyDefaultConfig", () => {
    it("uses DEFAULT_NODE_VERSION when minNodeVersion is not specified", () => {
        const project = new TypeScriptProject({
            name: "test-project",
            defaultReleaseBranch: "main",
            minNodeVersion: undefined,
        });

        const snapshot = synthSnapshot(project);

        expect(snapshot["mise.toml"]).toMatch(/node = "26\.\d+\.\d+"/);
    });
});

describe("defaults", () => {
    /** Splits a version or caret range (`^10.8.1`) into its numeric parts. */
    const parts = (version: string) => version.replace(/^\^/, "").split(".").map(Number);

    it("default constructsVersion satisfies this library's own constructs peer range", () => {
        const peerRange: string = packageJson.peerDependencies.constructs;
        const [peerMajor, peerMinor, peerPatch] = parts(peerRange);
        const [major, minor, patch] = parts(defaults.constructsVersion);

        expect(peerRange.startsWith("^")).toBe(true);
        expect(major).toBe(peerMajor);
        expect(minor * 1_000_000 + patch).toBeGreaterThanOrEqual(peerMinor * 1_000_000 + peerPatch);
    });

    it("projen peer range is the projen version the library is built with", () => {
        expect(packageJson.peerDependencies.projen).toBe(packageJson.devDependencies.projen);
    });
});
