import { describe, expect, it } from "vitest";
import { lindenhafen, testbrett } from "@kapitalist/engine/board-data";
import { ownerOf, squareLabel } from "./board-text.js";

const nameOf = (id: string) => (id === "p1" ? "Anna" : "?");

describe("board-text", () => {
  const prop = testbrett.squares[1]!;
  it("labels a free property", () => {
    expect(squareLabel(testbrett, 1, {}, nameOf)).toBe("Feld 1, 100 K$, Grundmiete 4.000 K$, frei");
    expect(ownerOf(testbrett, 1, {})).toBeUndefined();
  });
  it("labels an owned property", () => {
    const owners = { [prop.id]: "p1" };
    expect(squareLabel(testbrett, 1, owners, nameOf)).toBe(
      "Feld 1, 100 K$, Grundmiete 4.000 K$, gehört Anna",
    );
    expect(ownerOf(testbrett, 1, owners)).toBe("p1");
  });
  it("labels non-properties by name", () => {
    expect(squareLabel(testbrett, 4, {}, nameOf)).toBe("Gefängnis");
    expect(ownerOf(testbrett, 4, { "feld-4": "p1" })).toBeUndefined();
    const jail = lindenhafen.squares.findIndex((s) => s.kind === "jail");
    expect(squareLabel(lindenhafen, jail, {}, nameOf)).toBe(lindenhafen.squares[jail]!.name);
  });
  it("labels property squares of lindenhafen", () => {
    const i = lindenhafen.squares.findIndex((s) => s.kind === "property");
    expect(squareLabel(lindenhafen, i, {}, nameOf)).toMatch(/, frei$/);
  });
  it("handles unknown indices", () => {
    expect(squareLabel(testbrett, 99, {}, nameOf)).toBe("");
    expect(ownerOf(testbrett, -1, {})).toBeUndefined();
  });
});
