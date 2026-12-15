import { describe, expect, it } from "vitest";
import { getBoard } from "./index.js";
import { rentFor } from "./rent.js";
import { makeState } from "./testkit.js";

const board = getBoard("testbrett")!;
const prop = (i: number) => {
  const sq = board.squares[i]!;
  if (sq.kind !== "property") throw new Error("not a property");
  return sq;
};
const both = { "feld-5": "p2", "feld-7": "p2" };

describe("rentFor", () => {
  it("is the base rent for a single square and 0 when free", () => {
    expect(rentFor(board, makeState({ owners: { "feld-5": "p2" } }), 5)).toBe(prop(5).rent);
    expect(rentFor(board, makeState(), 5)).toBe(0);
  });

  it("doubles for a whole group without buildings", () => {
    expect(rentFor(board, makeState({ owners: both }), 5)).toBe(prop(5).rent * 2);
  });

  it("doubles an unbuilt square even when another square in the group has buildings", () => {
    const s = makeState({ owners: both, buildings: { "feld-7": 1 } });
    expect(rentFor(board, s, 5)).toBe(prop(5).rent * 2);
  });

  it("does not double when a square of the group is mortgaged; the mortgaged square pays 0", () => {
    const s = makeState({ owners: both, mortgaged: ["feld-7"] });
    expect(rentFor(board, s, 5)).toBe(prop(5).rent);
    expect(rentFor(board, s, 7)).toBe(0);
  });

  it("follows the ladder for levels 1 to 5", () => {
    for (let level = 1; level <= 5; level++) {
      const s = makeState({ owners: both, buildings: { "feld-5": level, "feld-7": level } });
      expect(rentFor(board, s, 5)).toBe(prop(5).buildRents[level - 1]);
    }
  });

  it("is not affected by the owner being in jail", () => {
    const s = makeState({ owners: both, jail: { p2: 0 } });
    expect(rentFor(board, s, 5)).toBe(prop(5).rent * 2);
  });
});
