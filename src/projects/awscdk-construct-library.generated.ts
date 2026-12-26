// undefined
import { awscdk } from "projen";
import { Homebrew } from "../components/homebrew";
import { Mise } from "../components/mise";
import { Vitest } from "../components/vitest";
import { applyDefaults, defaultOptions } from "../config";
import { deepMerge } from "../utils";
import type { AwsCdkConstructLibraryProjectOptions } from "./awscdk-construct-library-options.generated";

export type { AwsCdkConstructLibraryProjectOptions } from "./awscdk-construct-library-options.generated";

/**
 * AwsCdkConstructLibraryProject with standard configuration and component integration
 *
 * Extends Projen's base class with opinionated defaults and automatic component setup.
 */
export class AwsCdkConstructLibraryProject extends awscdk.AwsCdkConstructLibrary {
    /**
     * @param options - Project configuration
     */
    constructor(options: AwsCdkConstructLibraryProjectOptions) {
        /* Separate component configuration from base Projen options */
        const { homebrew, homebrewOptions, mise, miseOptions, vitest, vitestOptions, ...baseOptions } = options;

        /* Merge default configuration with user options and initialize base class */
        const projectOptions = deepMerge<awscdk.AwsCdkConstructLibraryOptions>(defaultOptions.awscdk.AwsCdkConstructLibrary, baseOptions);
        super(projectOptions);

        /* Apply component defaults and instantiate enabled components */
        applyDefaults(this, [{ component: Homebrew, enabled: homebrew, options: homebrewOptions }, { component: Mise, enabled: mise, options: miseOptions }, { component: Vitest, enabled: vitest, options: vitestOptions }], projectOptions);
    }
}