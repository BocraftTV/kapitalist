import { describe, expect, it } from "vitest";
import { deltaText, easeOutCubic, tweenInt } from "./tween.js";

describe("easeOutCubic", () => {
  it("hits the ends, is monotonic and clamps", () => {
    expect(easeOutCubic(0)).toBe(0);
    expect(easeOutCubic(1)).toBe(1);
    expect(easeOutCubic(-1)).toBe(0);
    expect(easeOutCubic(2)).toBe(1);
    expect(easeOutCubic(0.5)).toBeGreaterThan(0.5);
    expect(easeOutCubic(0.6)).toBeGreaterThan(easeOutCubic(0.5));
  });
});

describe("tweenInt", () => {
  it("interpolates and clamps", () => {
    expect(tweenInt(100, 300, 0)).toBe(100);
    expect(tweenInt(100, 300, 0.5)).toBe(200);
    expect(tweenInt(100, 300, 1)).toBe(300);
    expect(tweenInt(100, 300, 5)).toBe(300);
    expect(tweenInt(300, 100, -2)).toBe(300);
    expect(Number.isInteger(tweenInt(0, 7, 0.33))).toBe(true);
  });
});

describe("deltaText", () => {
  it("signs amounts", () => {
    expect(deltaText(200)).toBe("+200 K$");
    expect(deltaText(-50)).toBe("−50 K$");
    expect(deltaText(1500)).toBe("+1.500 K$");
    expect(deltaText(-1500)).toBe("−1.500 K$");
  });
});
