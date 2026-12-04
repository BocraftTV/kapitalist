import { describe, expect, it } from "vitest";
import { getBoard, lindenhafen, testbrett } from "@kapitalist/engine/board-data";
import { buildingText, ownerOf, rollSummary, squareLabel } from "./board-text.js";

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
  it("adds buildings and mortgage to the label", () => {
    const owners = { [prop.id]: "p1" };
    expect(squareLabel(testbrett, 1, owners, nameOf, { buildings: { [prop.id]: 2 } })).toBe(
      "Feld 1, 100 K$, Grundmiete 4.000 K$, gehört Anna, 2 Häuser",
    );
    expect(
      squareLabel(testbrett, 1, owners, nameOf, {
        buildings: { [prop.id]: 5 },
        mortgaged: [prop.id],
      }),
    ).toBe("Feld 1, 100 K$, Grundmiete 4.000 K$, gehört Anna, Hotel, mit Hypothek");
  });
  it("words building levels", () => {
    expect([0, 1, 2, 4, 5].map(buildingText)).toEqual([
      "",
      "1 Haus",
      "2 Häuser",
      "4 Häuser",
      "Hotel",
    ]);
  });

  describe("ferries, utilities and taxes (testhafen)", () => {
    const hafen = getBoard("testhafen")!;
    const idx = (kind: string) => hafen.squares.findIndex((s) => s.kind === kind);
    const ferry = hafen.squares[idx("ferry")]!;
    it("labels a ferry free, owned and mortgaged", () => {
      const i = idx("ferry");
      expect(squareLabel(hafen, i, {}, nameOf)).toBe("Anleger 2, Fähranleger, 200 K$, frei");
      const owners = { [ferry.id]: "p1" };
      expect(squareLabel(hafen, i, owners, nameOf)).toBe(
        "Anleger 2, Fähranleger, 200 K$, gehört Anna",
      );
      expect(squareLabel(hafen, i, owners, nameOf, { mortgaged: [ferry.id] })).toBe(
        "Anleger 2, Fähranleger, 200 K$, gehört Anna, mit Hypothek",
      );
      expect(ownerOf(hafen, i, owners)).toBe("p1");
    });
    it("labels a utility and a tax", () => {
      expect(squareLabel(hafen, idx("utility"), {}, nameOf)).toBe("Werk 6, Werk, 150 K$, frei");
      expect(squareLabel(hafen, idx("tax"), {}, nameOf)).toBe("Steuer 3, Steuer 100 K$");
    });
  });
});

describe("rollSummary", () => {
  it("shows both dice and the sum", () => {
    expect(rollSummary({ dice: [3, 5], total: 8 })).toBe("3 + 5 = 8");
  });
});
