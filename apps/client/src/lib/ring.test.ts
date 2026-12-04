import { describe, expect, it } from "vitest";
import { cellBox, forwardPath, ringLayout, tokenSlot } from "./ring.js";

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

describe("forwardPath", () => {
  it("walks forward excluding the start", () => {
    expect(forwardPath(3, 6, 40)).toEqual([4, 5, 6]);
  });
  it("wraps around the end", () => {
    expect(forwardPath(38, 3, 40)).toEqual([39, 0, 1, 2, 3]);
  });
  it("is empty for equal or invalid squares", () => {
    expect(forwardPath(5, 5, 40)).toEqual([]);
    expect(forwardPath(-1, 5, 40)).toEqual([]);
    expect(forwardPath(1, 40, 40)).toEqual([]);
    expect(forwardPath(1, 2, 0)).toEqual([]);
  });
});

describe("cellBox", () => {
  it("returns percentages of the grid", () => {
    expect(cellBox({ row: 1, col: 1 }, 11)).toEqual({
      left: 0,
      top: 0,
      width: 100 / 11,
      height: 100 / 11,
    });
    const last = cellBox({ row: 11, col: 11 }, 11);
    expect(last.left + last.width).toBeCloseTo(100);
    expect(last.top + last.height).toBeCloseTo(100);
  });
});

describe("tokenSlot", () => {
  it("centres a single token", () => {
    expect(tokenSlot(0, 1)).toEqual({ x: 50, y: 50 });
  });
  it("gives every token of up to 6 its own slot inside the square", () => {
    for (let n = 1; n <= 6; n++) {
      const seen = new Set<string>();
      for (let i = 0; i < n; i++) {
        const { x, y } = tokenSlot(i, n);
        expect(x).toBeGreaterThan(0);
        expect(x).toBeLessThan(100);
        expect(y).toBeGreaterThan(0);
        expect(y).toBeLessThan(100);
        seen.add(`${x},${y}`);
      }
      expect(seen.size).toBe(n);
    }
  });
});
