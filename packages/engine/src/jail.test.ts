import { describe, expect, it } from "vitest";
import { applyAction, JAIL_FEE } from "./index.js";
import { createDiceRng } from "./test-rng.js";
import type { Action, GameState } from "./index.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";

const jailed = (attempts: number, extra: StateSpec = {}) =>
  makeState({ jail: { p1: attempts }, positions: { p1: 4 }, ...extra });
const roll = (s: GameState, faces: number[]) =>
  applyAction(s, "p1", { type: "rollDice" }, createDiceRng(faces));
const act = (s: GameState, a: Action) => applyAction(s, "p1", a, createDiceRng([]));
const ok = (r: ReturnType<typeof roll>) => {
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};

describe("payJailFee", () => {
  it("pays 50, frees the player and keeps the roll phase", () => {
    const r = ok(act(jailed(1), { type: "payJailFee" }));
    expect(r.state.money.p1).toBe(1500 - JAIL_FEE);
    expect(r.state.jail).toEqual({});
    expect(r.state.turnPhase).toBe("roll");
    expect(r.events).toEqual([
      { type: "jailFeePaid", playerId: "p1", amount: JAIL_FEE, forced: false, toPot: false },
    ]);
    const next = ok(roll(r.state, [2, 2]));
    expect(next.state.positions.p1).toBe(8);
    expect(next.state.turnPhase).toBe("roll");
    expect(next.state.doublesInTurn).toBe(1);
  });
  it("is WRONG_PHASE outside jail and after the roll", () => {
    expect(act(makeState(), { type: "payJailFee" })).toEqual({ ok: false, code: "WRONG_PHASE" });
    expect(act(jailed(0, { turnPhase: "end" }), { type: "payJailFee" })).toEqual({
      ok: false,
      code: "WRONG_PHASE",
    });
  });
  it("is NOT_ENOUGH_MONEY without 50", () => {
    expect(act(jailed(0, { money: { p1: JAIL_FEE - 1 } }), { type: "payJailFee" })).toEqual({
      ok: false,
      code: "NOT_ENOUGH_MONEY",
    });
  });
});

describe("rolling in jail", () => {
  it("a double frees without an extra roll", () => {
    const r = ok(roll(jailed(2), [1, 1]));
    expect(r.state.jail).toEqual({});
    expect(r.state.positions.p1).toBe(6);
    expect(r.state.doublesInTurn).toBe(0);
    expect(r.state.turnPhase).toBe("end");
    expect(r.state.money.p1).toBe(1500);
    expect(r.events.map((e) => e.type)).toEqual(["diceRolled", "jailEscaped"]);
  });
  it("a double onto a property offers it, never an extra roll", () => {
    const s = makeState({ jail: { p1: 0 }, positions: { p1: 5 } });
    const r = ok(roll(s, [1, 1]));
    expect(r.state.positions.p1).toBe(7);
    expect(r.state.jail).toEqual({});
    expect(r.state.turnPhase).toBe("buy");
    expect(r.state.doublesInTurn).toBe(0);
    const b = ok(act(r.state, { type: "buyProperty" }));
    expect(b.state.turnPhase).toBe("end");
    expect(b.state.doublesInTurn).toBe(0);
  });
  it("the first and second failure count, stay put and end the turn", () => {
    const a = ok(roll(jailed(0), [1, 2]));
    expect(a.state.jail).toEqual({ p1: 1 });
    expect(a.state.positions.p1).toBe(4);
    expect(a.state.turnPhase).toBe("end");
    expect(a.state.lastRoll).toMatchObject({ from: 4, to: 4 });
    expect(a.events).toEqual([
      { type: "diceRolled", playerId: "p1", dice: [1, 2], total: 3, from: 4, to: 4 },
      { type: "jailRollFailed", playerId: "p1", attempts: 1 },
    ]);
    const b = ok(roll(jailed(1), [1, 2]));
    expect(b.state.jail).toEqual({ p1: 2 });
    expect(b.state.turnPhase).toBe("end");
  });
  it("the third failure pays 50 and moves with that roll", () => {
    const r = ok(roll(jailed(2), [1, 2]));
    expect(r.state.jail).toEqual({});
    expect(r.state.money.p1).toBe(1500 - JAIL_FEE);
    expect(r.state.positions.p1).toBe(7);
    expect(r.state.turnPhase).toBe("buy");
    expect(r.events.map((e) => e.type)).toEqual([
      "diceRolled",
      "jailRollFailed",
      "jailFeePaid",
      "propertyOffered",
    ]);
    expect(r.events[2]).toEqual({
      type: "jailFeePaid",
      playerId: "p1",
      amount: JAIL_FEE,
      forced: true,
      toPot: false,
    });
  });
  it("the third failure without 50 is bankruptcy to the bank", () => {
    const s = jailed(2, {
      money: { p1: JAIL_FEE - 1 },
      owners: { "feld-1": "p1" },
      mortgaged: ["feld-1"],
    });
    const r = ok(roll(s, [1, 2]));
    expect(r.state.bankruptPlayerIds).toEqual(["p1"]);
    expect(r.state.owners).toEqual({});
    expect(r.state.money.p1).toBe(0);
    expect(r.state.jail).toEqual({});
    expect(r.state.activePlayerId).toBe("p2");
    expect(r.events.map((e) => e.type)).toEqual([
      "diceRolled",
      "jailRollFailed",
      "bankrupt",
      "turnStarted",
      "auctionStarted",
    ]);
    expect(r.state.turnPhase).toBe("auction");
    expect(r.state.resume).toEqual({ type: "phase", phase: "roll" });
    expect(r.events[2]).toMatchObject({
      creditorIds: [],
      money: 0,
      toBank: JAIL_FEE - 1,
    });
  });
  it("resets attempts when leaving", () => {
    const paid = ok(act(jailed(2), { type: "payJailFee" }));
    expect("p1" in paid.state.jail).toBe(false);
    const again = ok(roll({ ...paid.state, jail: {} }, [1, 2]));
    expect(again.state.jail).toEqual({});
  });
  it("landing on the jail square only visits", () => {
    const r = ok(roll(makeState({ positions: { p1: 1 } }), [1, 2]));
    expect(r.state.positions.p1).toBe(4);
    expect(r.state.jail).toEqual({});
  });
  it("the forced fee goes into debt when only liquidation covers it, then moves", () => {
    const s = jailed(2, { money: { p1: JAIL_FEE - 1 }, owners: { "feld-1": "p1" } });
    const r = ok(roll(s, [1, 2]));
    expect(r.state.turnPhase).toBe("debt");
    expect(r.state.money.p1).toBe(JAIL_FEE - 1);
    expect(r.state.resume).toEqual({ type: "move", steps: 3 });
    expect(r.state.lastRoll).toMatchObject({ seq: 1, from: 4, to: 4 });
    expect(r.events.map((e) => e.type)).toEqual(["diceRolled", "jailRollFailed", "debtStarted"]);
    expect(r.events[0]).toMatchObject({ type: "diceRolled", from: 4, to: 4 });
    const m = ok(
      applyAction(r.state, "p1", { type: "mortgage", squareId: "feld-1" }, createDiceRng([])),
    );
    const p = ok(applyAction(m.state, "p1", { type: "payDebt" }, createDiceRng([])));
    expect(p.state.jail).toEqual({});
    expect(p.state.positions.p1).toBe(7);
    expect(p.state.turnPhase).toBe("buy");
    expect(p.state.lastRoll).toMatchObject({ seq: 1, from: 4, to: 7 });
    expect(p.events.map((e) => e.type)).toEqual(["debtPaid", "propertyOffered"]);
  });
  it("keeps the roll at the jail square if the player goes bankrupt before paying", () => {
    const s = jailed(2, { money: { p1: JAIL_FEE - 1 }, owners: { "feld-1": "p1" } });
    const r = ok(roll(s, [1, 2]));
    const bankrupt = ok(
      applyAction(r.state, "p1", { type: "declareBankruptcy" }, createDiceRng([])),
    );
    expect(bankrupt.state.bankruptPlayerIds).toContain("p1");
    expect(bankrupt.state.lastRoll).toMatchObject({ seq: 1, from: 4, to: 4 });
    expect(bankrupt.events.some((event) => event.type === "diceRolled")).toBe(false);
  });
});
