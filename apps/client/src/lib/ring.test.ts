import { describe, expect, it } from "vitest";
import { ringLayout } from "./ring.js";

describe("ringLayout", () => {
  it("lays 16 squares on the perimeter of a 5x5 grid", () => {
    const cells = ringLayout(16)!;
    expect(cells).toHaveLength(16);
    expect(cells[0]).toEqual({ row: 1, col: 1 });
    expect(cells[4]).toEqual({ row: 1, col: 5 });
    expect(cells[8]).toEqual({ row: 5, col: 5 });
    expect(cells[12]).toEqual({ row: 5, col: 1 });
    expect(new Set(cells.map((c) => `${c.row},${c.col}`)).size).toBe(16);
    for (const c of cells) {
      expect(c.row === 1 || c.row === 5 || c.col === 1 || c.col === 5).toBe(true);
      expect(c.row).toBeGreaterThanOrEqual(1);
      expect(c.col).toBeLessThanOrEqual(5);
    }
  });

  it("lays 40 squares on the perimeter of an 11x11 grid", () => {
    const cells = ringLayout(40)!;
    expect(cells).toHaveLength(40);
    expect(new Set(cells.map((c) => `${c.row},${c.col}`)).size).toBe(40);
    expect(cells[0]).toEqual({ row: 1, col: 1 });
    expect(cells[10]).toEqual({ row: 1, col: 11 });
    expect(cells[20]).toEqual({ row: 11, col: 11 });
    expect(cells[30]).toEqual({ row: 11, col: 1 });
    for (const c of cells) {
      expect(c.row === 1 || c.row === 11 || c.col === 1 || c.col === 11).toBe(true);
    }
  });

  it("lays 4 squares on a 2x2 grid", () => {
    expect(ringLayout(4)).toEqual([
      { row: 1, col: 1 },
      { row: 1, col: 2 },
      { row: 2, col: 2 },
      { row: 2, col: 1 },
    ]);
  });

  it("returns null for unsuitable counts", () => {
    expect(ringLayout(10)).toBeNull();
    expect(ringLayout(0)).toBeNull();
    expect(ringLayout(2)).toBeNull();
  });
});
