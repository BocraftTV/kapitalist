import { describe, expect, it } from "vitest";
import { centreScroll, focusSquare } from "./board-focus.js";

const game = {
  positions: { a: 3, b: 12, c: 20 },
  activePlayerId: "b",
  removedPlayerIds: [] as string[],
  bankruptPlayerIds: [] as string[],
};

describe("focusSquare", () => {
  it("uses the viewer's own position", () => {
    expect(focusSquare(game, "a")).toBe(3);
  });
  it("falls back to the active player for bankrupt or removed viewers", () => {
    expect(focusSquare({ ...game, bankruptPlayerIds: ["a"] }, "a")).toBe(12);
    expect(focusSquare({ ...game, removedPlayerIds: ["a"] }, "a")).toBe(12);
  });
  it("falls back to the active player for unknown or missing viewers", () => {
    expect(focusSquare(game, "zzz")).toBe(12);
    expect(focusSquare(game)).toBe(12);
  });
});

describe("centreScroll", () => {
  const viewport = { w: 300, h: 300 };
  const content = { w: 700, h: 700 };
  it("centres the cell", () => {
    expect(centreScroll({ x: 300, y: 350, size: 100 }, viewport, content)).toEqual({
      left: 200,
      top: 250,
    });
  });
  it("clamps at 0", () => {
    expect(centreScroll({ x: 0, y: 0, size: 60 }, viewport, content)).toEqual({ left: 0, top: 0 });
  });
  it("clamps at the maximum", () => {
    expect(centreScroll({ x: 640, y: 640, size: 60 }, viewport, content)).toEqual({
      left: 400,
      top: 400,
    });
  });
  it("never scrolls when the content fits", () => {
    expect(centreScroll({ x: 50, y: 50, size: 50 }, viewport, { w: 200, h: 200 })).toEqual({
      left: 0,
      top: 0,
    });
  });
});
