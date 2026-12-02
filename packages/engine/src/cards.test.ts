import { describe, expect, it } from "vitest";
import { testbrett } from "./board-data.js";
import { getDecks } from "./boards/index.js";
import type { DeckDef } from "./cards/types.js";
import { validateDecks } from "./cards/validate.js";

function errorsOf(decks: DeckDef[]): string {
  const r = validateDecks(testbrett, decks);
  return r.ok ? "" : r.errors.join();
}
const deck = (cards: DeckDef["cards"]): DeckDef[] => [{ id: "testkarten", name: "T", cards }];

describe("validateDecks", () => {
  it("accepts the testbrett decks", () => {
    const decks = getDecks("testbrett")!;
    expect(validateDecks(testbrett, decks)).toEqual({ ok: true });
    expect(getDecks("nope")).toBeUndefined();
  });
  it("accepts valid cards", () => {
    const d = deck([
      { id: "a", effect: { type: "moveTo", squareId: "feld-3" } },
      { id: "b", effect: { type: "moveBy", steps: -3 } },
    ]);
    expect(errorsOf(d)).toBe("");
  });
  it("rejects unknown, missing and extra decks", () => {
    expect(errorsOf([{ id: "x", name: "X", cards: [] }])).toContain("unknown deck");
    expect(errorsOf([])).toContain("missing deck");
    expect(errorsOf([...deck([]), { id: "x", name: "X", cards: [] }])).toContain("unknown deck x");
  });
  it("rejects empty deck names", () => {
    expect(errorsOf([{ id: "testkarten", name: " ", cards: [] }])).toContain("empty name");
  });
  it("rejects duplicate card ids", () => {
    const c = { id: "a", effect: { type: "moveBy", steps: 1 } } as const;
    expect(errorsOf(deck([c, c]))).toContain("duplicate card id");
  });
  it("rejects bad moveTo and moveBy", () => {
    expect(errorsOf(deck([{ id: "a", effect: { type: "moveTo", squareId: "zz" } }]))).toContain(
      "unknown square",
    );
    for (const steps of [0, 16, -16, 1.5]) {
      expect(errorsOf(deck([{ id: "a", effect: { type: "moveBy", steps } }]))).toContain(
        "invalid steps",
      );
    }
  });
});
