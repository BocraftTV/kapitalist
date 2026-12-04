// Keeps `--vv-height` (visual viewport height) and `--kb-inset` (on-screen keyboard height) on the root element so
// sheets can stay above the keyboard. Pure helper plus an installer; no-op where `visualViewport` is missing.

export function keyboardInset(m: {
  innerHeight: number;
  vvHeight: number;
  vvOffsetTop: number;
}): number {
  return Math.max(0, Math.round(m.innerHeight - m.vvHeight - m.vvOffsetTop));
}

interface ViewportLike {
  height: number;
  offsetTop: number;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface ViewportWindow {
  innerHeight: number;
  visualViewport?: ViewportLike | null;
}

export interface VarRoot {
  style: {
    setProperty(name: string, value: string): void;
    removeProperty(name: string): unknown;
  };
}

export function installViewportVars(win: ViewportWindow, root: VarRoot): () => void {
  const vv = win.visualViewport;
  if (!vv) return () => {};
  const update = () => {
    root.style.setProperty("--vv-height", `${Math.round(vv.height)}px`);
    root.style.setProperty(
      "--kb-inset",
      `${keyboardInset({ innerHeight: win.innerHeight, vvHeight: vv.height, vvOffsetTop: vv.offsetTop })}px`,
    );
  };
  update();
  vv.addEventListener("resize", update);
  vv.addEventListener("scroll", update);
  return () => {
    vv.removeEventListener("resize", update);
    vv.removeEventListener("scroll", update);
    root.style.removeProperty("--vv-height");
    root.style.removeProperty("--kb-inset");
  };
}
