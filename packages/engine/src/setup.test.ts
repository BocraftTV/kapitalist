import { describe, expect, it } from "vitest";
import {
  createGame,
  createSeededRng,
  defaultRules,
  getBoard,
  getDecks,
  START_MONEY,
  STATE_VERSION,
} from "./index.js";
import type { BoardDefinition } from "./index.js";

const board = getBoard("testbrett")!;
const make = (playerIds: string[], b: BoardDefinition = board, seed = 1) =>
  createGame({ board: b, rules: defaultRules, playerIds, rng: createSeededRng(seed) });

describe("createGame cards and auctions", () => {
  it("starts with empty discards, no auction and no jail cards", () => {
    const r = createGame({
      board,
      rules: {},
      playerIds: ["a", "b"],
      rng: createSeededRng(1),
    });
    if (!r.ok) throw new Error("setup failed");
    expect(r.state.auction).toBeNull();
    expect(r.state.auctionQueue).toEqual([]);
    expect(r.state.jailCards).toEqual({});
    expect(r.state.trade).toBeNull();
    expect(r.state.tradeSeq).toBe(0);
    expect(Object.values(r.state.secret.discards).every((d) => d.length === 0)).toBe(true);
  });
});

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
    expect(mk({ pot: true }).ok).toBe(true);
    for (const bad of [
      { pot: "yes" },
      { pot: 1 },
      null,
      [],
      "x",
      1,
      { foo: 1 },
      Object.create({ a: 1 }),
    ]) {
      expect(mk(bad)).toEqual({ ok: false, code: "INVALID_RULES" });
    }
  });
  it("merges rules over the defaults", () => {
    const mk = (rules: object) =>
      createGame({ board, rules, playerIds: ["a", "b"], rng: createSeededRng(1) });
    const empty = mk({});
    const on = mk({ pot: true });
    if (!empty.ok || !on.ok) throw new Error("setup failed");
    expect(empty.state.rules.pot).toBe(false);
    expect(empty.state.pot).toBe(0);
    expect(on.state.rules.pot).toBe(true);
    expect(on.state.pot).toBe(0);
  });
  it("sets the initial fields", () => {
    const r = make(["a", "b", "c"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const s = r.state;
    expect(s).toMatchObject({
      boardId: "testbrett",
      activePlayerId: s.playerOrder[0],
      turnPhase: "roll",
      turn: 1,
      positions: { a: 0, b: 0, c: 0 },
      lastRoll: null,
      rollSeq: 0,
      winnerIds: [],
      removedPlayerIds: [],
      bankruptPlayerIds: [],
      money: { a: START_MONEY, b: START_MONEY, c: START_MONEY },
      owners: {},
      jail: {},
      doublesInTurn: 0,
      buildings: {},
      mortgaged: [],
      interestDue: [],
      debts: [],
      resume: null,
      stateVersion: STATE_VERSION,
      pot: 0,
      rules: { pot: false },
    });
    expect(s.stateVersion).toBe(6);
    expect(s.log.map((e) => e.event.type)).toEqual(["gameStarted", "turnStarted"]);
    expect(s.logSeq).toBe(2);
    expect([...s.playerOrder].sort()).toEqual(["a", "b", "c"]);
    expect(Object.keys(s.secret.decks)).toEqual(["testkarten"]);
    expect([...s.secret.decks.testkarten!].sort()).toEqual(
      getDecks("testbrett")![0]!
        .cards.map((c) => c.id)
        .sort(),
    );
    expect(r.events).toEqual([
      { type: "gameStarted", firstPlayerId: s.playerOrder[0] },
      { type: "turnStarted", playerId: s.playerOrder[0], turn: 1 },
    ]);
  });
  it("is deterministic with a seed", () => {
    expect(make(["a", "b"], board, 5)).toEqual(make(["a", "b"], board, 5));
  });
  it("shuffles the order from the seed only", () => {
    const order = (seed: number) => {
      const r = make(["a", "b", "c", "d"], board, seed);
      return r.ok ? r.state.playerOrder.join("") : "";
    };
    expect(order(7)).toBe(order(7));
    expect(order(7)).toBe("cbda");
    const distinct = new Set(Array.from({ length: 50 }, (_, i) => order(i + 1)));
    expect(distinct.size).toBeGreaterThanOrEqual(2);
  });
});
