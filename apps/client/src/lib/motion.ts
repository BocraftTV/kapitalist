// Motion helpers. Durations live in styles/motion.css; JS reads them from the document root.

/** Parses a CSS time ("250ms", "0.5s", "0") into milliseconds; `fallback` when unparsable. */
export function parseCssDuration(value: string, fallback: number): number {
  const m = /^\s*(-?\d*\.?\d+)\s*(ms|s)?\s*$/i.exec(value);
  if (!m) return fallback;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return m[2]?.toLowerCase() === "s" ? n * 1000 : n;
}

/** Reads `--motion-<name>` from the root element; `fallback` without a DOM or value. */
export function motionMs(name: string, fallback: number): number {
  if (typeof document === "undefined" || typeof getComputedStyle !== "function") return fallback;
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--motion-${name}`);
  return parseCssDuration(value, fallback);
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Per-step walk time: `min(stepMs, maxMs / steps)`; 0 for no steps. */
export function walkStepMs(steps: number, stepMs: number, maxMs: number): number {
  if (steps <= 0) return 0;
  return Math.min(stepMs, maxMs / steps);
}
