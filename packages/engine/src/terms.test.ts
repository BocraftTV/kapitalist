import { describe, expect, it } from "vitest";
import { getBoard } from "./board-data.js";
import { allPropertyTerms, propertyTerms } from "./terms.js";
import { makeState } from "./testkit.js";

const board = getBoard("testbrett")!;

describe("propertyTerms", () => {
  it("pays half the price and charges 10 % interest on redeeming", () => {
    // feld-1 costs 100: value 50, interest 5.
    expect(propertyTerms(board, makeState(), "feld-1")).toMatchObject({
      mortgage: 50,
      redeem: 55,
    });
  });
  it("rounds interest up", () => {
    // feld-5 costs 120 -> value 60, interest 6; feld-9 costs 140 -> value 70, interest 7.
    expect(propertyTerms(board, makeState(), "feld-5")).toMatchObject({ mortgage: 60, redeem: 66 });
  });
  it("adds the second interest for open takeover interest", () => {
    const s = makeState({ mortgaged: ["feld-5"], interestDue: ["feld-5"] });
    expect(propertyTerms(board, s, "feld-5")).toMatchObject({ mortgage: 60, redeem: 72 });
  });
  it("is undefined for non-properties and unknown squares", () => {
    expect(propertyTerms(board, makeState(), "feld-0")).toBeUndefined();
    expect(propertyTerms(board, makeState(), "nope")).toBeUndefined();
  });
  it("lists owned squares only", () => {
    const s = makeState({ owners: { "feld-1": "p1", "feld-3": "p2" } });
    expect(Object.keys(allPropertyTerms(board, s)).sort()).toEqual(["feld-1", "feld-3"]);
  });
});
