import type { RuleConfig } from "../types.js";

/**
 * Default value of every rule variant (RuleConfig pattern). The lobby settings are spread over
 * these defaults at game start: `{ ...defaultRules, ...settings }`.
 */
export const defaultRules: RuleConfig = { pot: false };
