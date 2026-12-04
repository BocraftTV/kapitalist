import { describe, expect, it } from "vitest";
import { installViewportVars, keyboardInset } from "./viewport.js";

describe("keyboardInset", () => {
  it("is 0 without keyboard", () => {
    expect(keyboardInset({ innerHeight: 667, vvHeight: 667, vvOffsetTop: 0 })).toBe(0);
  });
  it("is the covered height with keyboard", () => {
    expect(keyboardInset({ innerHeight: 667, vvHeight: 367, vvOffsetTop: 0 })).toBe(300);
  });
  it("subtracts the offset", () => {
    expect(keyboardInset({ innerHeight: 667, vvHeight: 367, vvOffsetTop: 100 })).toBe(200);
  });
  it("never goes negative", () => {
    expect(keyboardInset({ innerHeight: 667, vvHeight: 700, vvOffsetTop: 0 })).toBe(0);
  });
});

describe("installViewportVars", () => {
  function fake() {
    const listeners = new Map<string, Set<() => void>>();
    const vv = {
      height: 667,
      offsetTop: 0,
      addEventListener: (t: string, l: () => void) => {
        if (!listeners.has(t)) listeners.set(t, new Set());
        listeners.get(t)!.add(l);
      },
      removeEventListener: (t: string, l: () => void) => listeners.get(t)?.delete(l),
    };
    const props = new Map<string, string>();
    const root = {
      style: {
        setProperty: (n: string, v: string) => void props.set(n, v),
        removeProperty: (n: string) => props.delete(n),
      },
    };
    return { vv, props, root, listeners };
  }

  it("sets the variables and follows resize", () => {
    const { vv, props, root, listeners } = fake();
    installViewportVars({ innerHeight: 667, visualViewport: vv }, root);
    expect(props.get("--vv-height")).toBe("667px");
    expect(props.get("--kb-inset")).toBe("0px");
    vv.height = 367;
    listeners.get("resize")!.forEach((l) => l());
    expect(props.get("--vv-height")).toBe("367px");
    expect(props.get("--kb-inset")).toBe("300px");
  });

  it("removes listeners and variables on cleanup", () => {
    const { vv, props, root, listeners } = fake();
    const stop = installViewportVars({ innerHeight: 667, visualViewport: vv }, root);
    stop();
    expect(listeners.get("resize")!.size).toBe(0);
    expect(listeners.get("scroll")!.size).toBe(0);
    expect(props.size).toBe(0);
  });

  it("is a no-op without visualViewport", () => {
    const { props, root } = fake();
    installViewportVars({ innerHeight: 667 }, root)();
    expect(props.size).toBe(0);
  });
});
