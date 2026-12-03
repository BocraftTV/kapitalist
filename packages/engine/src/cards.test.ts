import { describe, expect, it } from "vitest";
import { testbrett, testhafen } from "./board-data.js";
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
  it("rejects more than one jailFree card per deck", () => {
    const d = deck([
      { id: "a", effect: { type: "jailFree" } },
      { id: "b", effect: { type: "jailFree" } },
    ]);
    expect(errorsOf(d)).toContain("more than one jailFree");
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
  it("rejects moves onto card squares or the goToJail square", () => {
    expect(errorsOf(deck([{ id: "a", effect: { type: "moveTo", squareId: "feld-2" } }]))).toContain(
      "forbidden square",
    );
    expect(
      errorsOf(deck([{ id: "a", effect: { type: "moveTo", squareId: "feld-12" } }])),
    ).toContain("forbidden square");
  });
  it("rejects moveBy from a card square onto a card square", () => {
    for (const steps of [8, -8]) {
      expect(errorsOf(deck([{ id: "a", effect: { type: "moveBy", steps } }]))).toContain(
        "card square onto a card square",
      );
    }
  });
  it("rejects amounts that are not positive integers", () => {
    const bad = [0, -5, 1.5];
    for (const amount of bad) {
      for (const type of ["receive", "pay", "payEachPlayer", "collectFromEachPlayer"] as const) {
        expect(errorsOf(deck([{ id: "a", effect: { type, amount } }]))).toContain("invalid amount");
      }
    }
    expect(
      errorsOf(deck([{ id: "a", effect: { type: "payPerBuilding", perHouse: 0, perHotel: 10 } }])),
    ).toContain("invalid amount");
    expect(
      errorsOf(deck([{ id: "a", effect: { type: "payPerBuilding", perHouse: 10, perHotel: -1 } }])),
    ).toContain("invalid amount");
  });
  it("has one card per effect type and one Freibrief on the testbrett", () => {
    const cards = getDecks("testbrett")![0]!.cards;
    expect(new Set(cards.map((c) => c.effect.type)).size).toBe(9);
    expect(cards.filter((c) => c.effect.type === "jailFree")).toHaveLength(1);
  });
});

describe("moveToNearest validation", () => {
  it("accepts the testhafen decks", () => {
    expect(validateDecks(testhafen, getDecks("testhafen")!)).toEqual({ ok: true });
  });
  it("rejects a kind the board does not have", () => {
    const d = deck([{ id: "a", effect: { type: "moveToNearest", kind: "ferry" } }]);
    expect(errorsOf(d)).toContain("but the board has none");
  });
  it("rejects an invalid kind", () => {
    const effect = {
      type: "moveToNearest",
      kind: "street",
    } as unknown as DeckDef["cards"][0]["effect"];
    expect(errorsOf(deck([{ id: "a", effect }]))).toContain("invalid nearest kind");
  });
});
