import { describe, expect, it } from "vitest";
import { applyAction, getBoard } from "./index.js";
import type { Action, GameState } from "./index.js";
import { liquidationValue } from "./debt.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";

const board = getBoard("testbrett")!;
const act = (s: GameState, id: string, a: Action) => applyAction(s, id, a, createDiceRng([]));
const roll = (s: GameState, faces: number[]) =>
  applyAction(s, s.activePlayerId, { type: "rollDice" }, createDiceRng(faces));
const ok = (r: ReturnType<typeof act>) => {
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};
// p1 lands on feld-7 (owned by p2, base rent 750) with the given cash.
const rentDebt = (extra: StateSpec = {}) =>
  makeState({
    positions: { p1: 3 },
    money: { p1: 700 },
    owners: { "feld-7": "p2", "feld-1": "p1" },
    ...extra,
  });

describe("liquidationValue", () => {
  it("counts mortgage values of unmortgaged squares and building sales", () => {
    const s = makeState({
      owners: { "feld-1": "p1", "feld-3": "p1", "feld-5": "p1", "feld-7": "p2" },
      mortgaged: ["feld-3"],
      buildings: { "feld-5": 2 },
    });
    // feld-1: 50, feld-3 mortgaged: 0, feld-5: 60 + 2 * 25
    expect(liquidationValue(s, board, "p1")).toBe(160);
  });
});

describe("debt phase", () => {
  it("rent above cash but covered by liquidation starts a debt", () => {
    const r = ok(roll(rentDebt(), [1, 3]));
    expect(r.state.turnPhase).toBe("debt");
    expect(r.state.money).toMatchObject({ p1: 700, p2: 1500 });
    expect(r.state.debts).toEqual([
      { debtorId: "p1", creditors: [{ playerId: "p2", amount: 750 }], reason: "rent" },
    ]);
    expect(r.state.resume).toEqual({ type: "phase", phase: "end" });
    expect(r.events.map((e) => e.type)).toEqual(["diceRolled", "debtStarted"]);
  });
  it("only the debtor may act", () => {
    const s = ok(roll(rentDebt(), [1, 3])).state;
    expect(act(s, "p2", { type: "payDebt" })).toEqual({ ok: false, code: "NOT_YOUR_TURN" });
  });
  it("payDebt needs the full amount", () => {
    const s = ok(roll(rentDebt(), [1, 3])).state;
    expect(act(s, "p1", { type: "payDebt" })).toEqual({ ok: false, code: "NOT_ENOUGH_MONEY" });
    expect(act(s, "p1", { type: "rollDice" })).toEqual({ ok: false, code: "WRONG_PHASE" });
    expect(act(s, "p1", { type: "endTurn" })).toEqual({ ok: false, code: "WRONG_PHASE" });
  });
  it("mortgaging then paying settles the debt and resumes with end", () => {
    const s = ok(roll(rentDebt(), [1, 3])).state;
    const m = ok(act(s, "p1", { type: "mortgage", squareId: "feld-1" }));
    const p = ok(act(m.state, "p1", { type: "payDebt" }));
    expect(p.state.turnPhase).toBe("end");
    expect(p.state.debts).toEqual([]);
    expect(p.state.resume).toBeNull();
    expect(p.state.money).toMatchObject({ p1: 0, p2: 2250 });
    expect(p.events.map((e) => e.type)).toEqual(["debtPaid"]);
  });
  it("resumes with roll after a double", () => {
    const s = ok(roll(rentDebt({ positions: { p1: 5 } }), [1, 1])).state;
    expect(s.turnPhase).toBe("debt");
    expect(s.resume).toEqual({ type: "phase", phase: "roll" });
    const m = ok(act(s, "p1", { type: "mortgage", squareId: "feld-1" }));
    expect(ok(act(m.state, "p1", { type: "payDebt" })).state.turnPhase).toBe("roll");
  });
  it("declareBankruptcy hands everything to the creditor and starts the next turn", () => {
    const s = ok(roll(rentDebt(), [1, 3])).state;
    const r = ok(act(s, "p1", { type: "declareBankruptcy" }));
    expect(r.state.bankruptPlayerIds).toEqual(["p1"]);
    expect(r.state.debts).toEqual([]);
    expect(r.state.activePlayerId).toBe("p2");
    expect(r.state.turnPhase).toBe("roll");
    expect(r.state.owners["feld-1"]).toBe("p2");
  });
  it("instant bankruptcy when liquidation does not cover the debt", () => {
    const r = ok(roll(rentDebt({ money: { p1: 600 } }), [1, 3]));
    expect(r.state.bankruptPlayerIds).toEqual(["p1"]);
    expect(r.state.activePlayerId).toBe("p2");
    expect(r.events.map((e) => e.type)).toEqual(["diceRolled", "bankrupt", "turnStarted"]);
  });
  it("a mortgaged square waives the rent", () => {
    const r = ok(roll(rentDebt({ mortgaged: ["feld-7"] }), [1, 3]));
    expect(r.state.money.p1).toBe(700);
    expect(r.events.map((e) => e.type)).toEqual(["diceRolled", "rentWaived"]);
    expect(r.state.turnPhase).toBe("end");
  });
});
