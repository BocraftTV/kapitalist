import { describe, expect, it } from "vitest";
import type { BoardDefinition } from "./board/types.js";
import { validateBoard } from "./board/validate.js";
import {
  getBoard,
  boardIds,
  DEFAULT_BOARD_ID,
  testbrett,
  lindenhafen,
  testhafen,
} from "./board-data.js";

const clone = (): BoardDefinition => JSON.parse(JSON.stringify(testbrett));

function errorsOf(b: BoardDefinition): string[] {
  const r = validateBoard(b);
  return r.ok ? [] : r.errors;
}

describe("validateBoard", () => {
  it("accepts testbrett", () => {
    expect(validateBoard(testbrett)).toEqual({ ok: true });
    expect(testbrett.squares).toHaveLength(16);
  });
  it("registry", () => {
    expect(getBoard(DEFAULT_BOARD_ID)).toBe(lindenhafen);
    expect(getBoard("testbrett")).toBe(testbrett);
    expect(getBoard("toString")).toBeUndefined();
    expect(boardIds).toEqual(["testbrett", "lindenhafen", "testhafen"]);
  });
  it("rejects too few squares", () => {
    const b = clone();
    b.squares = b.squares.slice(0, 3);
    expect(errorsOf(b).join()).toContain("at least");
  });
  it("rejects duplicate square ids", () => {
    const b = clone();
    b.squares[1]!.id = "feld-0";
    expect(errorsOf(b).join()).toContain("duplicate square id");
  });
  it("rejects a non-start first square and multiple starts", () => {
    const b = clone();
    b.squares[0] = { kind: "blank", id: "feld-0", name: "x" };
    expect(errorsOf(b).join()).toContain("square 0");
    const c = clone();
    c.squares[4] = { kind: "start", id: "feld-4", name: "Start 2" };
    expect(errorsOf(c).join()).toContain("exactly one");
  });
  it("rejects empty names", () => {
    const b = clone();
    b.squares[4]!.name = "  ";
    expect(errorsOf(b).join()).toContain("empty name");
  });
  it("rejects empty board and group names", () => {
    const b = clone();
    b.name = " ";
    expect(errorsOf(b).join()).toContain("board has an empty name");
    const c = clone();
    c.groups[0]!.name = "";
    expect(errorsOf(c).join()).toContain("has an empty name");
  });
  it("rejects group problems", () => {
    const b = clone();
    b.groups.push({ id: "gruppe-1", name: "dup", houseCost: 50 });
    expect(errorsOf(b).join()).toContain("duplicate group");
    const c = clone();
    c.groups.push({ id: "gruppe-9", name: "unused", houseCost: 50 });
    expect(errorsOf(c).join()).toContain("has no squares");
    const d = clone();
    d.squares[1] = {
      kind: "property",
      id: "feld-1",
      name: "Feld 1",
      groupId: "nope",
      price: 100,
      rent: 10,
      buildRents: [20, 30, 40, 50, 60],
    };
    expect(errorsOf(d).join()).toContain("unknown group");
  });
  it("rejects deck problems", () => {
    const b = clone();
    b.deckIds.push("testkarten");
    expect(errorsOf(b).join()).toContain("duplicate deck");
    const c = clone();
    c.squares[2] = { kind: "card", id: "feld-2", name: "Feld 2", deckId: "nope" };
    expect(errorsOf(c).join()).toContain("unknown deck");
  });
  it("requires exactly one jail", () => {
    const none = clone();
    none.squares[4] = { kind: "blank", id: "feld-4", name: "Feld 4" };
    expect(errorsOf(none).join()).toContain("exactly one jail");
    const two = clone();
    two.squares[6] = { kind: "jail", id: "feld-6", name: "Zweites Gefängnis" };
    expect(errorsOf(two).join()).toContain("exactly one jail");
  });
  it("rejects invalid prices and rents", () => {
    for (const bad of [0, -5, 10.5]) {
      const b = clone();
      const sq = b.squares[1]!;
      if (sq.kind === "property") sq.price = bad;
      expect(errorsOf(b).join()).toContain("invalid price");
      const c = clone();
      const sc = c.squares[1]!;
      if (sc.kind === "property") sc.rent = bad;
      expect(errorsOf(c).join()).toContain("invalid rent");
    }
  });
  it("rejects an invalid house cost", () => {
    for (const bad of [0, -50, 12.5]) {
      const b = clone();
      b.groups[0]!.houseCost = bad;
      expect(errorsOf(b).join()).toContain("invalid house cost");
    }
  });
  it("rejects an invalid build rent ladder", () => {
    const ladders: number[][] = [
      [1, 2, 3, 4],
      [5000, 5001, 5002, 5003, 5004, 5005],
      [0, 5, 6, 7, 8],
      [5000, 5000, 5001, 5002, 5003],
      [5000, 6000, 5500, 7000, 8000],
      [4000, 5000, 6000, 7000, 8000],
      [5000.5, 6000, 7000, 8000, 9000],
    ];
    for (const bad of ladders) {
      const b = clone();
      const sq = b.squares[1]!;
      if (sq.kind === "property") sq.buildRents = bad as unknown as typeof sq.buildRents;
      expect(errorsOf(b).join()).toContain("invalid build rent ladder");
    }
  });
  it("allows several goToJail squares", () => {
    const b = clone();
    b.squares[6] = { kind: "goToJail", id: "feld-6", name: "Noch einmal" };
    expect(validateBoard(b)).toEqual({ ok: true });
  });
  it("accepts testhafen", () => {
    expect(validateBoard(testhafen)).toEqual({ ok: true });
    expect(testhafen.squares).toHaveLength(16);
  });
  it("rejects a ferry without a price", () => {
    const b = clone();
    b.squares[6] = { kind: "ferry", id: "feld-6", name: "F", price: 0 };
    expect(errorsOf(b).join()).toContain("invalid price");
  });
  it("rejects invalid tax amounts", () => {
    for (const amount of [-1, 1.5]) {
      const b = clone();
      b.squares[6] = { kind: "tax", id: "feld-6", name: "S", amount };
      expect(errorsOf(b).join()).toContain("invalid tax amount");
    }
  });
  it("rejects more than 4 ferries and more than 2 utilities", () => {
    const ferries = clone();
    for (const i of [2, 6, 8, 10, 14]) {
      ferries.squares[i] = { kind: "ferry", id: `f-${i}`, name: "F", price: 100 };
    }
    expect(errorsOf(ferries).join()).toContain("more than 4 ferries");
    const utilities = clone();
    for (const i of [2, 6, 8]) {
      utilities.squares[i] = { kind: "utility", id: `u-${i}`, name: "U", price: 100 };
    }
    expect(errorsOf(utilities).join()).toContain("more than 2 utilities");
  });
});
