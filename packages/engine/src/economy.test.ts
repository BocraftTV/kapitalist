import { describe, expect, it } from "vitest";
import { applyAction, getBoard } from "./index.js";
import { createDiceRng } from "./test-rng.js";
import type { GameEvent, GameState } from "./index.js";
import { transferBankruptcy } from "./economy.js";
import { rentFor } from "./rent.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";

const board = getBoard("testbrett")!;
const base = (i: number) => {
  const sq = board.squares[i]!;
  if (sq.kind !== "property") throw new Error("not a property");
  return sq.rent;
};
const roll = (s: GameState, faces: number[]) =>
  applyAction(s, s.activePlayerId, { type: "rollDice" }, createDiceRng(faces));
const ok = (r: ReturnType<typeof roll>) => {
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};
// p1 stands on square 4 minus the roll and lands on square 7 (owned by p2 in these specs).
const rentSpec = (extra: StateSpec = {}) =>
  makeState({ positions: { p1: 3 }, owners: { "feld-7": "p2" }, ...extra });

describe("rent", () => {
  it("pays the base rent to the owner", () => {
    const r = ok(roll(rentSpec(), [1, 3]));
    expect(r.state.money.p1).toBe(1500 - base(7));
    expect(r.state.money.p2).toBe(1500 + base(7));
    expect(r.state.turnPhase).toBe("end");
    expect(r.events).toContainEqual({
      type: "rentPaid",
      playerId: "p1",
      ownerId: "p2",
      square: 7,
      amount: base(7),
    });
  });
  it("doubles the rent for a full group", () => {
    const s = rentSpec({ owners: { "feld-7": "p2", "feld-5": "p2" } });
    expect(rentFor(board, s, 7)).toBe(base(7) * 2);
    const r = ok(roll(s, [1, 3]));
    expect(r.state.money.p1).toBe(1500 - base(7) * 2);
  });
  it("does not double for a group split between owners", () => {
    const s = rentSpec({ owners: { "feld-7": "p2", "feld-5": "p3" } });
    expect(rentFor(board, s, 7)).toBe(base(7));
  });
  it("is 0 for free and non-property squares", () => {
    expect(rentFor(board, makeState(), 7)).toBe(0);
    expect(rentFor(board, makeState(), 0)).toBe(0);
  });
  it("costs nothing on an own square", () => {
    const r = ok(roll(rentSpec({ owners: { "feld-7": "p1" } }), [1, 3]));
    expect(r.state.money.p1).toBe(1500);
    expect(r.state.turnPhase).toBe("end");
  });
  it("is collected by a jailed owner", () => {
    const r = ok(roll(rentSpec({ jail: { p2: 1 } }), [1, 3]));
    expect(r.state.money.p2).toBe(1500 + base(7));
    expect(r.state.jail.p2).toBe(1);
  });
  it("gives an extra roll after paying rent with a double", () => {
    const r = ok(roll(makeState({ positions: { p1: 5 }, owners: { "feld-7": "p2" } }), [1, 1]));
    expect(r.state.turnPhase).toBe("roll");
  });
});

describe("bankruptcy", () => {
  it("to the owner: money and properties move, debtor is out", () => {
    const s = rentSpec({
      money: { p1: base(7) - 1 },
      owners: { "feld-7": "p2", "feld-1": "p1", "feld-3": "p1" },
      mortgaged: ["feld-1", "feld-3"],
    });
    const r = ok(roll(s, [1, 3]));
    expect(r.state.bankruptPlayerIds).toEqual(["p1"]);
    expect(r.state.money.p1).toBe(0);
    // The creditor pays 10 % takeover interest (5 K$) on each of the two mortgages.
    expect(r.state.money.p2).toBe(1500 + base(7) - 1 - 10);
    expect(r.state.mortgaged).toEqual(["feld-1", "feld-3"]);
    expect(r.state.owners).toEqual({ "feld-7": "p2", "feld-1": "p2", "feld-3": "p2" });
    expect(r.state.activePlayerId).toBe("p2");
    expect(r.state.turnPhase).toBe("roll");
    expect(r.state.turn).toBe(2);
    expect(r.state.winnerIds).toEqual([]);
    expect(r.events).toContainEqual({
      type: "bankrupt",
      playerId: "p1",
      creditorIds: ["p2"],
      heirId: "p2",
      money: base(7) - 1,
      buildingSale: 0,
      toBank: 0,
    });
  });
  it("to the bank: properties become free", () => {
    const s = makeState({
      active: "p1",
      jail: { p1: 2 },
      money: { p1: 10 },
      owners: { "feld-1": "p1", "feld-5": "p2" },
    });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(s, board, "p1", [], false, events);
    expect(r.owners).toEqual({ "feld-5": "p2" });
    expect(r.money).toMatchObject({ p1: 0, p2: 1500 });
    expect(r.jail).toEqual({});
    expect(r.bankruptPlayerIds).toEqual(["p1"]);
    expect(r.activePlayerId).toBe("p1");
    expect(events[0]).toMatchObject({ creditorIds: [], money: 0, buildingSale: 0, toBank: 10 });
  });
  it("splits cash between several creditors, the remainder goes to the bank", () => {
    const s = makeState({ money: { p1: 100 } });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(s, board, "p1", ["p2", "p3"], false, events);
    expect(r.money).toEqual({ p1: 0, p2: 1550, p3: 1550 });
    expect(events[0]).toMatchObject({ money: 100, toBank: 0 });
    const odd = transferBankruptcy(
      makeState({ money: { p1: 101 } }),
      board,
      "p1",
      ["p2", "p3"],
      false,
      [],
    );
    expect(odd.money.p2).toBe(1550);
  });
  it("ends the game with exactly one winner when 2 players remain", () => {
    const s = rentSpec({ players: ["p1", "p2"], money: { p1: 1 } });
    const r = ok(roll(s, [1, 3]));
    expect(r.state.winnerIds).toEqual(["p2"]);
    expect(r.events.map((e) => e.type).slice(-2)).toEqual(["bankrupt", "gameEnded"]);
    expect(applyAction(r.state, "p2", { type: "rollDice" }, createDiceRng([]))).toEqual({
      ok: false,
      code: "GAME_OVER",
    });
  });
  it("passes the turn to the next alive player, skipping bankrupt ones", () => {
    const s = rentSpec({
      players: ["p1", "p2", "p3"],
      active: "p1",
      money: { p1: 1 },
      bankrupt: [],
    });
    const r = ok(roll({ ...s, owners: { "feld-7": "p3" } }, [1, 3]));
    expect(r.state.activePlayerId).toBe("p2");
    const t = makeState({ turnPhase: "end", active: "p2", bankrupt: ["p3"] });
    const n = applyAction(t, "p2", { type: "endTurn" }, createDiceRng([]));
    expect(n.ok && n.state.activePlayerId).toBe("p1");
  });
});
