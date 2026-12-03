// Test helper (not in the build): RNG with a fixed die sequence.
import type { Rng } from "./types.js";

/**
 * Test RNG with a fixed sequence of die faces (1-6), consumed by `int(6)` calls in order.
 * Throws when the sequence is exhausted or asked for anything but a die, instead of guessing.
 */
export function createDiceRng(faces: readonly number[]): Rng & { remaining(): number } {
  let i = 0;
  return {
    int(maxExclusive) {
      if (maxExclusive !== 6)
        throw new Error(`dice rng: expected int(6), got int(${maxExclusive})`);
      if (i >= faces.length) throw new Error("dice rng: sequence exhausted");
      return faces[i++]! - 1;
    },
    remaining: () => faces.length - i,
  };
}
