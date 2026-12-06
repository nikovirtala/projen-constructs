import { synthSnapshot } from "projen/lib/util/synth";
import { describe, expect, it } from "vitest";
import { AwsCdkConstructLibraryProject, JsiiProject, TypeScriptProject } from "../src";

const year = new Date().getFullYear();

const constructLibrary = (options: Partial<ConstructorParameters<typeof AwsCdkConstructLibraryProject>[0]>) =>
    new AwsCdkConstructLibraryProject({
        name: "test-construct",
        defaultReleaseBranch: "main",
        author: "Test Author",
        authorAddress: "test@example.com",
        repositoryUrl: "https://github.com/test/test.git",
        cdkVersion: "2.223.0",
        ...options,
    });

describe("LICENSE", () => {
    it("starts an MIT license with its title, then the copyright line", () => {
        const snapshot = synthSnapshot(constructLibrary({ license: "MIT", copyrightOwner: "Test Owner" }));

        expect(snapshot.LICENSE).toMatch(
            new RegExp(`^MIT License\\n\\nCopyright \\(c\\) ${year} Test Owner\\n\\nPermission is hereby granted`),
        );
    });

    it("names the author when no copyright owner is set, like projen does", () => {
        const snapshot = synthSnapshot(
            new TypeScriptProject({
                name: "test-project",
                defaultReleaseBranch: "main",
                license: "MIT",
                authorName: "Test Author",
            }),
        );

        expect(snapshot.LICENSE).toMatch(/^MIT License\n\nCopyright \(c\) \d{4} Test Author\n/);
    });

    it("keeps a copyright period that is set", () => {
        const snapshot = synthSnapshot(
            constructLibrary({ license: "MIT", copyrightOwner: "Test Owner", copyrightPeriod: "2020-2026" }),
        );

        expect(snapshot.LICENSE).toMatch(/^MIT License\n\nCopyright \(c\) 2020-2026 Test Owner\n/);
    });

    it("titles an MIT No Attribution license", () => {
        const snapshot = synthSnapshot(
            new JsiiProject({
                name: "test-jsii",
                defaultReleaseBranch: "main",
                author: "Test Author",
                authorAddress: "test@example.com",
                repositoryUrl: "https://github.com/test/test.git",
                license: "MIT-0",
            }),
        );

        expect(snapshot.LICENSE).toMatch(/^MIT No Attribution\n\nCopyright \d{4} Test Author\n/);
    });

    it("leaves a license whose text already carries its title as projen writes it", () => {
        const snapshot = synthSnapshot(constructLibrary({}));

        expect(snapshot.LICENSE).toMatch(/^\s+Apache License\n/);
        expect(snapshot.LICENSE).not.toContain("MIT License");
    });

    it("writes no LICENSE when the project is not licensed", () => {
        const snapshot = synthSnapshot(constructLibrary({ licensed: false }));

        expect(snapshot.LICENSE).toBeUndefined();
    });

    it("keeps a single LICENSE file", () => {
        const project = constructLibrary({ license: "MIT" });

        expect(project.files.filter((file) => file.path === "LICENSE")).toHaveLength(1);
    });
});
