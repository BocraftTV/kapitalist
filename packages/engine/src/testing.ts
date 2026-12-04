// Test-only entry (subpath `@kapitalist/engine/testing`, source condition only, not in the build).
export { playRandomGame, chooseAction } from "./playbot.js";
export type { Step, PlayOptions } from "./playbot.js";
export { makeState } from "./testkit.js";
export type { StateSpec } from "./testkit.js";
export { createDiceRng } from "./test-rng.js";
