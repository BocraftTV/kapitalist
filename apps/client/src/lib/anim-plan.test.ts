import type { GameViewMessage } from "@kapitalist/shared";
import { describe, expect, it } from "vitest";
import { EMPTY_PLAN, planAnimations } from "./anim-plan.js";

type Event = GameViewMessage["log"][number]["event"];

function view(over: Partial<GameViewMessage> = {}): GameViewMessage {
  return {
    boardId: "b",
    playerOrder: ["a", "b"],
    activePlayerId: "a",
    positions: { a: 0, b: 0 },
    lastRoll: null,
    removedPlayerIds: [],
    bankruptPlayerIds: [],
    money: { a: 1500, b: 1500 },
    owners: {},
    buildings: {},
    mortgaged: [],
    log: [],
    ...over,
  } as unknown as GameViewMessage;
}

function roll(playerId: string, from: number, to: number): Event {
  return { type: "diceRolled", playerId, dice: [1, 2], total: 3, from, to };
}

function logOf(...events: Event[]): GameViewMessage["log"] {
  return events.map((event, i) => ({ seq: i + 1, event }));
}

const N = 40;

describe("planAnimations", () => {
  it("walks 3 to 10", () => {
    const prev = view({ positions: { a: 3, b: 0 } });
    const next = view({ positions: { a: 10, b: 0 }, log: logOf(roll("a", 3, 10)) });
    const plan = planAnimations(prev, next, N);
    expect(plan.moves).toEqual([
      { playerId: "a", from: 3, segments: [{ kind: "walk", path: [4, 5, 6, 7, 8, 9, 10] }] },
    ]);
  });

  it("wraps 38 to 3", () => {
    const prev = view({ positions: { a: 38, b: 0 } });
    const next = view({ positions: { a: 3, b: 0 }, log: logOf(roll("a", 38, 3)) });
    expect(planAnimations(prev, next, N).moves[0]!.segments).toEqual([
      { kind: "walk", path: [39, 0, 1, 2, 3] },
    ]);
  });

  it("walks then jumps when sent to jail", () => {
    const prev = view({ positions: { a: 27, b: 0 } });
    const next = view({ positions: { a: 10, b: 0 }, log: logOf(roll("a", 27, 30)) });
    expect(planAnimations(prev, next, N).moves[0]!.segments).toEqual([
      { kind: "walk", path: [28, 29, 30] },
      { kind: "jump", to: 10 },
    ]);
  });

  it("only jumps on third doubles", () => {
    const prev = view({ positions: { a: 5, b: 0 } });
    const next = view({ positions: { a: 10, b: 0 }, log: logOf(roll("a", 5, 5)) });
    expect(planAnimations(prev, next, N).moves[0]!.segments).toEqual([{ kind: "jump", to: 10 }]);
  });

  it("walks then jumps after a moveBy -3 card", () => {
    const prev = view({ positions: { a: 4, b: 0 } });
    const next = view({ positions: { a: 4, b: 0 }, log: logOf(roll("a", 4, 7)) });
    expect(planAnimations(prev, next, N).moves).toEqual([]);
    const next2 = view({ positions: { a: 4, b: 0 }, log: logOf(roll("a", 4, 7)) });
    next2.positions.a = 2;
    expect(planAnimations(prev, next2, N).moves[0]!.segments).toEqual([
      { kind: "walk", path: [5, 6, 7] },
      { kind: "jump", to: 2 },
    ]);
  });

  it("jumps for a far card move", () => {
    const prev = view({ positions: { a: 4, b: 0 } });
    const next = view({ positions: { a: 30, b: 0 }, log: logOf(roll("a", 4, 7)) });
    expect(planAnimations(prev, next, N).moves[0]!.segments).toEqual([
      { kind: "walk", path: [5, 6, 7] },
      { kind: "jump", to: 30 },
    ]);
  });

  it("does not move on a failed jail roll", () => {
    const prev = view({ positions: { a: 10, b: 0 } });
    const next = view({ positions: { a: 10, b: 0 }, log: logOf(roll("a", 10, 10)) });
    expect(planAnimations(prev, next, N).moves).toEqual([]);
  });

  it("ignores bankrupt players", () => {
    const prev = view({ positions: { a: 3, b: 0 } });
    const next = view({
      positions: { a: 20, b: 0 },
      bankruptPlayerIds: ["a"],
      log: logOf(roll("a", 3, 6)),
    });
    expect(planAnimations(prev, next, N).moves).toEqual([]);
  });

  it("reports dice changes by lastRoll seq", () => {
    const rec = { seq: 1, playerId: "a", dice: [1, 2], total: 3, from: 0, to: 3 };
    const prev = view();
    const next = view({ lastRoll: rec as GameViewMessage["lastRoll"] });
    expect(planAnimations(prev, next, N).dice).toBe(true);
    expect(planAnimations(next, next, N).dice).toBe(false);
  });

  it("reports money deltas", () => {
    const next = view({ money: { a: 1400, b: 1550 } });
    expect(planAnimations(view(), next, N).money).toEqual({ a: -100, b: 50 });
  });

  it("reports square changes", () => {
    const prev = view({ owners: { s1: "a", s2: "a" }, buildings: { s1: 1 }, mortgaged: ["s2"] });
    const next = view({
      owners: { s1: "a", s2: "a", s3: "b" },
      buildings: { s1: 2 },
      mortgaged: [],
    });
    const squares = planAnimations(prev, next, N).squares;
    expect(squares).toHaveLength(3);
    expect(squares).toContainEqual({ squareId: "s1", owner: false, level: true, mortgage: false });
    expect(squares).toContainEqual({ squareId: "s2", owner: false, level: false, mortgage: true });
    expect(squares).toContainEqual({ squareId: "s3", owner: true, level: false, mortgage: false });
  });

  it("reports the newest new card seq", () => {
    const card: Event = {
      type: "cardDrawn",
      playerId: "a",
      deckId: "d",
      cardId: "c",
      effect: { type: "money", amount: 10 },
    } as unknown as Event;
    const prev = view({ log: logOf(card) });
    const next = view({
      log: [...prev.log, { seq: 2, event: card }, { seq: 3, event: card }],
    });
    expect(planAnimations(prev, next, N).cardSeq).toBe(3);
    expect(planAnimations(prev, prev, N).cardSeq).toBeNull();
  });

  it("returns the empty plan for null prev, busy, other board and log gaps", () => {
    const prev = view({ positions: { a: 3, b: 0 }, log: logOf(roll("a", 3, 3)) });
    const next = view({
      positions: { a: 10, b: 0 },
      log: [{ seq: 2, event: roll("a", 3, 10) }],
    });
    expect(planAnimations(prev, next, N).moves).toHaveLength(1);
    expect(planAnimations(null, next, N)).toBe(EMPTY_PLAN);
    expect(planAnimations(prev, next, N, { busy: true })).toBe(EMPTY_PLAN);
    expect(planAnimations(prev, { ...next, boardId: "x" }, N)).toBe(EMPTY_PLAN);
    const gap = view({ positions: { a: 10, b: 0 }, log: [{ seq: 9, event: roll("a", 3, 10) }] });
    expect(planAnimations(prev, gap, N)).toBe(EMPTY_PLAN);
  });

  it("does not mutate its inputs", () => {
    const prev = view({ positions: { a: 3, b: 0 } });
    const next = view({ positions: { a: 10, b: 0 }, log: logOf(roll("a", 3, 10)) });
    const a = JSON.stringify(prev);
    const b = JSON.stringify(next);
    planAnimations(prev, next, N);
    expect(JSON.stringify(prev)).toBe(a);
    expect(JSON.stringify(next)).toBe(b);
  });
});
