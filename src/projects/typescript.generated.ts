// undefined
import { typescript } from "projen";
import { Homebrew } from "../components/homebrew";
import { Mise } from "../components/mise";
import { Vitest } from "../components/vitest";
import { applyDefaults, defaultOptions } from "../config";
import { deepMerge } from "../utils";
import type { TypeScriptProjectOptions } from "./typescript-options.generated";

export type { TypeScriptProjectOptions } from "./typescript-options.generated";

/**
 * TypeScriptProject with standard configuration and component integration
 *
 * Extends Projen's base class with opinionated defaults and automatic component setup.
 */
export class TypeScriptProject extends typescript.TypeScriptProject {
    /**
     * @param options - Project configuration
     */
    constructor(options: TypeScriptProjectOptions) {
        /* Separate component configuration from base Projen options */
        const { homebrew, homebrewOptions, mise, miseOptions, vitest, vitestOptions, ...baseOptions } = options;

        /* Merge default configuration with user options and initialize base class */
        const projectOptions = deepMerge<typescript.TypeScriptProjectOptions>(defaultOptions.typescript.TypeScriptProject, baseOptions);
        super(projectOptions);

        /* Apply component defaults and instantiate enabled components */
        applyDefaults(this, [{ component: Homebrew, enabled: homebrew, options: homebrewOptions }, { component: Mise, enabled: mise, options: miseOptions }, { component: Vitest, enabled: vitest, options: vitestOptions }], projectOptions);
    }
}