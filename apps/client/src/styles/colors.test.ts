/// <reference types="node" />
// Reads colors.css (only here, never in the app) and checks the color rules: the player colors must stay apart
// and readable on the board square, and the QR code needs a strong contrast.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("./colors.css", import.meta.url), "utf8");

/** Value of a `--name: #rrggbb;` declaration. */
export function cssColor(name: string): string {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\s*;`));
  if (!m) throw new Error(`colors.css has no hex color --${name}`);
  return m[1]!;
}

type Rgb = [number, number, number];
const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;

function lab(c: Rgb): [number, number, number] {
  const lin = c.map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const [r, g, b] = lin as Rgb;
  const x = (0.4124564 * r + 0.3575761 * g + 0.1804375 * b) / 0.95047;
  const y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
  const z = (0.0193339 * r + 0.119192 * g + 0.9503041 * b) / 1.08883;
  const fn = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const [fx, fy, fz] = [fn(x), fn(y), fn(z)] as Rgb;
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export const deltaE = (a: Rgb, b: Rgb): number => {
  const [l1, a1, b1] = lab(a);
  const [l2, a2, b2] = lab(b);
  return Math.hypot(l1 - l2, a1 - a2, b1 - b2);
};

/** WCAG relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const [r, g, b] = rgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const players = [0, 1, 2, 3, 4, 5].map((i) => `player-${i}`);

describe("player colors on the board square", () => {
  it("keeps all six player colors at least ΔE 20 apart", () => {
    for (let i = 0; i < players.length; i++) {
      for (let j = i + 1; j < players.length; j++) {
        const d = deltaE(rgb(cssColor(players[i]!)), rgb(cssColor(players[j]!)));
        expect(d, `${players[i]} / ${players[j]}`).toBeGreaterThanOrEqual(20);
      }
    }
  });

  it("keeps every player color at least 3:1 against the token outline", () => {
    for (const p of players) {
      expect(contrast(cssColor(p), cssColor("token-outline")), p).toBeGreaterThanOrEqual(3);
    }
  });

  it("keeps the token outline at least 3:1 against every board square colour", () => {
    for (const bg of [
      "board-square",
      "board-start",
      "board-card",
      "board-jail",
      "board-go-to-jail",
      "board-ferry",
      "board-utility",
      "board-tax",
    ]) {
      expect(contrast(cssColor("token-outline"), cssColor(bg)), bg).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("property group colors", () => {
  it("keeps --group-1..8 at least ΔE 10 apart", () => {
    const groups = [1, 2, 3, 4, 5, 6, 7, 8].map((i) => `group-${i}`);
    for (let i = 0; i < groups.length; i++) {
      for (let j = i + 1; j < groups.length; j++) {
        const d = deltaE(rgb(cssColor(groups[i]!)), rgb(cssColor(groups[j]!)));
        expect(d, `${groups[i]} / ${groups[j]}`).toBeGreaterThanOrEqual(10);
      }
    }
  });
});

describe("QR code colors", () => {
  it("keeps at least 15:1 between dark and light modules", () => {
    expect(contrast(cssColor("qr-dark"), cssColor("qr-light"))).toBeGreaterThanOrEqual(15);
  });
});
