import { describe, expect, it } from "vitest";
import { createSeededRng } from "./rng.js";
import { createDiceRng } from "./test-rng.js";

describe("createSeededRng", () => {
  it("gives the same sequence for the same seed", () => {
    const a = createSeededRng(42);
    const b = createSeededRng(42);
    const seqA = Array.from({ length: 20 }, () => a.int(1000));
    const seqB = Array.from({ length: 20 }, () => b.int(1000));
    expect(seqA).toEqual(seqB);
  });

  it("stays within range", () => {
    const r = createSeededRng(7);
    for (let i = 0; i < 200; i++) {
      const v = r.int(6);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(6);
    }
  });
});

describe("createDiceRng", () => {
  it("returns the given faces as zero-based values in order", () => {
    const r = createDiceRng([3, 4]);
    expect(r.remaining()).toBe(2);
    expect(r.int(6)).toBe(2);
    expect(r.int(6)).toBe(3);
    expect(r.remaining()).toBe(0);
  });

  it("throws on non-6 and on exhaustion", () => {
    const r = createDiceRng([1]);
    expect(() => r.int(10)).toThrow();
    r.int(6);
    expect(() => r.int(6)).toThrow();
  });
});
