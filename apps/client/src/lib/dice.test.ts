import { describe, expect, it } from "vitest";
import { pips } from "./dice.js";

describe("pips", () => {
  it("has as many pips as the face", () => {
    for (let face = 1; face <= 6; face++) {
      const cells = pips(face);
      expect(cells).toHaveLength(face);
      expect(new Set(cells).size).toBe(face);
      expect(cells.every((c) => c >= 0 && c <= 8)).toBe(true);
    }
  });

  it("is empty for invalid faces", () => {
    expect(pips(0)).toEqual([]);
    expect(pips(7)).toEqual([]);
  });
});
