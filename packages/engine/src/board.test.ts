import { describe, expect, it } from "vitest";
import type { BoardDefinition } from "./board/types.js";
import { validateBoard } from "./board/validate.js";
import { getBoard, boardIds, DEFAULT_BOARD_ID, testbrett } from "./board-data.js";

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
    expect(getBoard(DEFAULT_BOARD_ID)).toBe(testbrett);
    expect(getBoard("toString")).toBeUndefined();
    expect(boardIds).toEqual(["testbrett"]);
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
    b.groups.push({ id: "gruppe-1", name: "dup" });
    expect(errorsOf(b).join()).toContain("duplicate group");
    const c = clone();
    c.groups.push({ id: "gruppe-9", name: "unused" });
    expect(errorsOf(c).join()).toContain("has no squares");
    const d = clone();
    d.squares[1] = { kind: "property", id: "feld-1", name: "Feld 1", groupId: "nope" };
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
});
