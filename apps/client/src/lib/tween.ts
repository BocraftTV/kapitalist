import { formatMoney } from "./money.js";

export function easeOutCubic(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return 1 - (1 - c) ** 3;
}

/** Integer between `from` and `to`; `t` is clamped to 0..1. */
export function tweenInt(from: number, to: number, t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return Math.round(from + (to - from) * c);
}

/** "+200 K$" or "−50 K$" (U+2212). */
export function deltaText(delta: number): string {
  if (delta < 0) return `−${formatMoney(-delta)}`;
  return `+${formatMoney(delta)}`;
}
