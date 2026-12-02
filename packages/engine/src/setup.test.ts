import { describe, expect, it } from "vitest";
import { createGame, createSeededRng, defaultRules, getBoard, STATE_VERSION } from "./index.js";
import type { BoardDefinition } from "./index.js";

const board = getBoard("testbrett")!;
const make = (playerIds: string[], b: BoardDefinition = board, seed = 1) =>
  createGame({ board: b, rules: defaultRules, playerIds, rng: createSeededRng(seed) });

describe("createGame", () => {
  it("rejects 1 and 7 players", () => {
    expect(make(["a"])).toEqual({ ok: false, code: "INVALID_PLAYERS" });
    expect(make(["a", "b", "c", "d", "e", "f", "g"])).toEqual({
      ok: false,
      code: "INVALID_PLAYERS",
    });
  });
  it("rejects duplicate and empty ids", () => {
    expect(make(["a", "a"])).toEqual({ ok: false, code: "INVALID_PLAYERS" });
    expect(make(["a", ""])).toEqual({ ok: false, code: "INVALID_PLAYERS" });
  });
  it("rejects an invalid board", () => {
    const bad = { ...board, squares: board.squares.slice(0, 2) };
    expect(make(["a", "b"], bad)).toEqual({ ok: false, code: "INVALID_BOARD" });
  });
  it("validates rules", () => {
    const mk = (rules: unknown) =>
      createGame({
        board,
        rules: rules as never,
        playerIds: ["a", "b"],
        rng: createSeededRng(1),
      });
    expect(mk(defaultRules).ok).toBe(true);
    for (const bad of [null, [], "x", 1, { foo: 1 }, Object.create({ a: 1 })]) {
      expect(mk(bad)).toEqual({ ok: false, code: "INVALID_RULES" });
    }
  });
  it("sets the initial fields", () => {
    const r = make(["a", "b", "c"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const s = r.state;
    expect(s).toMatchObject({
      boardId: "testbrett",
      playerOrder: ["a", "b", "c"],
      activePlayerId: "a",
      turnPhase: "roll",
      turn: 1,
      positions: { a: 0, b: 0, c: 0 },
      lastRoll: null,
      rollSeq: 0,
      winnerIds: [],
      removedPlayerIds: [],
      stateVersion: STATE_VERSION,
    });
    expect(s.secret.decks).toEqual({ testkarten: [] });
    expect(r.events).toEqual([
      { type: "gameStarted", firstPlayerId: "a" },
      { type: "turnStarted", playerId: "a", turn: 1 },
    ]);
  });
  it("is deterministic with a seed", () => {
    expect(make(["a", "b"], board, 5)).toEqual(make(["a", "b"], board, 5));
  });
});
