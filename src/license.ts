import { License, type LicenseOptions } from "projen";
import type { IResolver } from "projen/lib/file";
import type { Project } from "projen/lib/project";

/**
 * Title lines for the licenses whose canonical text starts with one but whose
 * template in projen does not. projen's MIT template starts at the copyright line,
 * so a generated `LICENSE` is missing the "MIT License" title that GitHub, the SPDX
 * text and every other MIT `LICENSE` carry.
 *
 * @see https://spdx.org/licenses/MIT.html
 * @see https://spdx.org/licenses/MIT-0.html
 */
const LICENSE_TITLES: Readonly<Record<string, string>> = {
    MIT: "MIT License",
    "MIT-0": "MIT No Attribution",
};

/**
 * A projen `License` with its title line restored above projen's license text.
 */
class TitledLicense extends License {
    private readonly title: string;

    constructor(project: Project, options: LicenseOptions & { readonly title: string }) {
        super(project, options);
        this.title = options.title;
    }

    protected override synthesizeContent(resolver: IResolver): string | undefined {
        const text = super.synthesizeContent(resolver);
        return text === undefined ? undefined : `${this.title}\n\n${text}`;
    }
}

/**
 * The project options that decide who and which years the copyright line names.
 */
export interface LicenseCopyrightOptions {
    /** The author of a jsii project, which `JsiiProject` passes on as `authorName`. */
    readonly author?: string;
    readonly authorName?: string;
    readonly copyrightOwner?: string;
    readonly copyrightPeriod?: string;
}

/**
 * Replaces the `LICENSE` projen wrote with one that carries the license's title,
 * for the licenses in {@link LICENSE_TITLES}. The copyright owner falls back to the
 * author the same way projen's `NodeProject` and `JsiiProject` do.
 */
export function addLicenseTitle(project: Project, spdx: string | undefined, options: LicenseCopyrightOptions): void {
    const title = spdx === undefined ? undefined : LICENSE_TITLES[spdx];
    if (spdx === undefined || title === undefined) return;
    if (!(project.tryFindFile("LICENSE") instanceof License)) return;

    project.tryRemoveFile("LICENSE");
    new TitledLicense(project, {
        spdx,
        title,
        copyrightOwner: options.copyrightOwner ?? options.authorName ?? options.author,
        copyrightPeriod: options.copyrightPeriod,
    });
}
