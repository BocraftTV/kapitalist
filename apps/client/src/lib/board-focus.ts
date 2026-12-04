/** Square the zoomed board centres on: the viewer's own token, else the active player's. */
export function focusSquare(
  game: {
    positions: Record<string, number>;
    activePlayerId: string;
    removedPlayerIds: string[];
    bankruptPlayerIds: string[];
  },
  me?: string,
): number {
  const inGame =
    me !== undefined &&
    Object.hasOwn(game.positions, me) &&
    !game.removedPlayerIds.includes(me) &&
    !game.bankruptPlayerIds.includes(me);
  const id = inGame ? me : game.activePlayerId;
  return game.positions[id] ?? 0;
}

/** Scroll offsets (px) that centre `cell` in the viewport, clamped to the scroll range. */
export function centreScroll(
  cell: { x: number; y: number; size: number },
  viewport: { w: number; h: number },
  content: { w: number; h: number },
): { left: number; top: number } {
  const clamp = (v: number, max: number) => Math.min(Math.max(v, 0), Math.max(0, max));
  return {
    left: clamp(cell.x + cell.size / 2 - viewport.w / 2, content.w - viewport.w),
    top: clamp(cell.y + cell.size / 2 - viewport.h / 2, content.h - viewport.h),
  };
}
