/// <reference types="node" />
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { motionMs, parseCssDuration, prefersReducedMotion, walkStepMs } from "./motion.js";

const css = readFileSync(new URL("../styles/motion.css", import.meta.url), "utf8");
const reduceStart = css.indexOf("@media (prefers-reduced-motion: reduce)");
const base = css.slice(0, reduceStart);
const reduce = css.slice(reduceStart);

describe("parseCssDuration", () => {
  it("parses ms, s and bare numbers", () => {
    expect(parseCssDuration("250ms", 1)).toBe(250);
    expect(parseCssDuration(" 0.5s ", 1)).toBe(500);
    expect(parseCssDuration("0", 1)).toBe(0);
    expect(parseCssDuration("1.5S", 1)).toBe(1500);
  });
  it("falls back on garbage", () => {
    expect(parseCssDuration("", 7)).toBe(7);
    expect(parseCssDuration("fast", 7)).toBe(7);
    expect(parseCssDuration("-5ms", 7)).toBe(7);
    expect(parseCssDuration("10px", 7)).toBe(7);
  });
});

describe("walkStepMs", () => {
  it("caps the total walk time", () => {
    expect(walkStepMs(5, 110, 1000)).toBe(110);
    expect(walkStepMs(12, 110, 1000)).toBeCloseTo(1000 / 12);
    expect(walkStepMs(0, 110, 1000)).toBe(0);
    expect(walkStepMs(4, 0, 0)).toBe(0);
  });
});

describe("without a browser", () => {
  it("prefersReducedMotion is false and motionMs uses the fallback", () => {
    expect(prefersReducedMotion()).toBe(false);
    expect(motionMs("step", 110)).toBe(110);
  });
});

describe("motion.css", () => {
  it("defines every constant and keyframe", () => {
    for (const n of ["fast", "base", "sheet", "dice", "step", "walk-max", "money", "badge"])
      expect(base, n).toMatch(new RegExp(`--motion-${n}:\\s*\\d+ms;`));
    for (const n of ["out", "in-out"]) expect(base, n).toMatch(new RegExp(`--ease-${n}:`));
    for (const n of ["fade-in", "pop", "slide-up", "rise", "badge", "flip", "tumble"])
      expect(base, n).toContain(`@keyframes k-${n}`);
  });
  it("keeps every duration at 1200 ms or less", () => {
    for (const m of css.matchAll(/--motion-[\w-]+:\s*(\d+)ms;/g))
      expect(Number(m[1])).toBeLessThanOrEqual(1200);
  });
  it("zeroes walk and money under reduced motion", () => {
    for (const n of ["step", "walk-max", "money"])
      expect(reduce, n).toMatch(new RegExp(`--motion-${n}:\\s*0ms;`));
    expect(reduce).toMatch(/--motion-dice:\s*var\(--motion-fast\);/);
  });
  it("redefines transform keyframes opacity-only under reduced motion", () => {
    for (const n of ["pop", "slide-up", "rise", "badge", "flip", "tumble"])
      expect(reduce, n).toContain(`@keyframes k-${n}`);
    expect(reduce).not.toMatch(/transform/);
    expect(base).toMatch(/transform/);
  });
  it("uses no filters", () => {
    expect(css).not.toMatch(/filter|blur|feDropShadow/);
  });
});
