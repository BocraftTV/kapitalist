import type { GameViewMessage } from "@kapitalist/shared";
import { forwardPath } from "./ring.js";

/** One leg of a token's way: a walk over squares or a direct jump. */
export type MoveSegment = { kind: "walk"; path: number[] } | { kind: "jump"; to: number };

export interface TokenMove {
  playerId: string;
  from: number;
  segments: MoveSegment[];
}

export interface SquareChange {
  squareId: string;
  owner: boolean;
  level: boolean;
  mortgage: boolean;
}

export interface AnimationPlan {
  /** The dice were rolled (lastRoll.seq changed). */
  dice: boolean;
  moves: TokenMove[];
  /** Non-zero balance change per player. */
  money: Record<string, number>;
  squares: SquareChange[];
  /** Seq of the newest new cardDrawn event, else null. */
  cardSeq: number | null;
}

export const EMPTY_PLAN: AnimationPlan = Object.freeze({
  dice: false,
  moves: [],
  money: {},
  squares: [],
  cardSeq: null,
}) as AnimationPlan;

/**
 * Turns two consecutive snapshots into an animation overlay. The new snapshot is always the truth; log events only
 * trigger and shape animations, state is never rebuilt from them.
 */
export function planAnimations(
  prev: GameViewMessage | null,
  next: GameViewMessage,
  squareCount: number,
  opts: { busy?: boolean } = {},
): AnimationPlan {
  if (prev === null || opts.busy === true || prev.boardId !== next.boardId) return EMPTY_PLAN;

  const prevMax = prev.log.reduce((max, e) => Math.max(max, e.seq), -1);
  const fresh = next.log.filter((e) => e.seq > prevMax);
  const oldestSeq = next.log.length > 0 ? Math.min(...next.log.map((e) => e.seq)) : null;
  if (prev.log.length > 0 && oldestSeq !== null && oldestSeq > prevMax + 1) return EMPTY_PLAN;

  const dice = next.lastRoll !== null && next.lastRoll.seq !== (prev.lastRoll?.seq ?? null);

  const moves: TokenMove[] = [];
  for (const playerId of next.playerOrder) {
    if (next.bankruptPlayerIds.includes(playerId) || next.removedPlayerIds.includes(playerId)) {
      continue;
    }
    const start = prev.positions[playerId];
    const end = next.positions[playerId];
    if (start === undefined || end === undefined || start === end) continue;
    const segments: MoveSegment[] = [];
    let cursor = start;
    for (const entry of fresh) {
      const e = entry.event;
      if (e.type !== "diceRolled" || e.playerId !== playerId) continue;
      if (e.from !== cursor || e.to === e.from) continue;
      const path = forwardPath(cursor, e.to, squareCount);
      if (path.length === 0) continue;
      segments.push({ kind: "walk", path });
      cursor = e.to;
    }
    if (cursor !== end) segments.push({ kind: "jump", to: end });
    moves.push({ playerId, from: start, segments });
  }

  const money: Record<string, number> = {};
  for (const [id, value] of Object.entries(next.money)) {
    const before = prev.money[id];
    if (before !== undefined && before !== value) money[id] = value - before;
  }

  const ids = new Set([
    ...Object.keys(prev.owners),
    ...Object.keys(next.owners),
    ...Object.keys(prev.buildings),
    ...Object.keys(next.buildings),
    ...prev.mortgaged,
    ...next.mortgaged,
  ]);
  const squares: SquareChange[] = [];
  for (const squareId of ids) {
    const change: SquareChange = {
      squareId,
      owner: prev.owners[squareId] !== next.owners[squareId],
      level: prev.buildings[squareId] !== next.buildings[squareId],
      mortgage: prev.mortgaged.includes(squareId) !== next.mortgaged.includes(squareId),
    };
    if (change.owner || change.level || change.mortgage) squares.push(change);
  }

  let cardSeq: number | null = null;
  for (const entry of fresh) {
    if (entry.event.type === "cardDrawn" && (cardSeq === null || entry.seq > cardSeq)) {
      cardSeq = entry.seq;
    }
  }

  return { dice, moves, money, squares, cardSeq };
}
