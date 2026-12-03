import { describe, expect, it } from "vitest";
import { applyAction } from "./index.js";
import { createDiceRng } from "./test-rng.js";
import type { Action, GameState } from "./index.js";
import { mortgageOptions } from "./mortgage.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";

const act = (s: GameState, a: Action, who = "p1") => applyAction(s, who, a, createDiceRng([]));
const ok = (r: ReturnType<typeof act>) => {
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};
const st = (extra: StateSpec = {}) =>
  makeState({ owners: { "feld-1": "p1", "feld-3": "p1", "feld-5": "p2" }, ...extra });

describe("mortgage", () => {
  it("pays the value and marks the square", () => {
    const r = ok(act(st(), { type: "mortgage", squareId: "feld-1" }));
    expect(r.state.money.p1).toBe(1550);
    expect(r.state.mortgaged).toEqual(["feld-1"]);
    expect(r.events).toEqual([{ type: "mortgageTaken", playerId: "p1", square: 1, amount: 50 }]);
  });
  it("is refused with buildings in the group", () => {
    const s = st({ buildings: { "feld-3": 1 } });
    expect(act(s, { type: "mortgage", squareId: "feld-1" })).toEqual({
      ok: false,
      code: "HAS_BUILDINGS",
    });
  });
  it("is refused when already mortgaged, foreign or not a property", () => {
    const s = st({ mortgaged: ["feld-1"] });
    expect(act(s, { type: "mortgage", squareId: "feld-1" })).toEqual({
      ok: false,
      code: "ALREADY_MORTGAGED",
    });
    expect(act(st(), { type: "mortgage", squareId: "feld-5" })).toEqual({
      ok: false,
      code: "NOT_OWNER",
    });
    expect(act(st(), { type: "mortgage", squareId: "feld-0" })).toEqual({
      ok: false,
      code: "UNKNOWN_SQUARE",
    });
  });
  it("is allowed for a non-active debtor in the debt phase", () => {
    const s = st({
      active: "p2",
      turnPhase: "debt",
      owners: { "feld-1": "p1" },
      debts: [{ debtorId: "p1", creditorId: "p2", amount: 2000, reason: "rent" }] as never,
      resume: { phase: "end" } as never,
    });
    expect(ok(act(s, { type: "mortgage", squareId: "feld-1" })).state.money.p1).toBe(1550);
  });
});

describe("redeem", () => {
  it("charges value plus interest", () => {
    const r = ok(act(st({ mortgaged: ["feld-1"] }), { type: "redeem", squareId: "feld-1" }));
    expect(r.state.money.p1).toBe(1445);
    expect(r.state.mortgaged).toEqual([]);
    expect(r.events).toEqual([{ type: "mortgageRedeemed", playerId: "p1", square: 1, amount: 55 }]);
  });
  it("charges the second interest and clears interestDue", () => {
    const s = st({ mortgaged: ["feld-1"], interestDue: ["feld-1"] });
    const r = ok(act(s, { type: "redeem", squareId: "feld-1" }));
    expect(r.state.money.p1).toBe(1500 - 60);
    expect(r.state.interestDue).toEqual([]);
  });
  it("fails when not mortgaged or too poor", () => {
    expect(act(st(), { type: "redeem", squareId: "feld-1" })).toEqual({
      ok: false,
      code: "NOT_MORTGAGED",
    });
    const poor = st({ mortgaged: ["feld-1"], money: { p1: 54 } });
    expect(act(poor, { type: "redeem", squareId: "feld-1" })).toEqual({
      ok: false,
      code: "NOT_ENOUGH_MONEY",
    });
  });
  it("is not allowed in the debt phase", () => {
    const s = st({
      active: "p2",
      turnPhase: "debt",
      mortgaged: ["feld-1"],
      debts: [{ debtorId: "p1", creditorId: "p2", amount: 2000, reason: "rent" }] as never,
      resume: { phase: "end" } as never,
    });
    expect(act(s, { type: "redeem", squareId: "feld-1" })).toEqual({
      ok: false,
      code: "WRONG_PHASE",
    });
  });
});

describe("mortgageOptions", () => {
  it("matches apply", () => {
    const s = st({ mortgaged: ["feld-3"], money: { p1: 60 } });
    const o = mortgageOptions(s, "p1");
    expect(o).toEqual({ mortgage: ["feld-1"], redeem: ["feld-3"] });
    for (const id of o.mortgage) expect(act(s, { type: "mortgage", squareId: id }).ok).toBe(true);
    for (const id of o.redeem) expect(act(s, { type: "redeem", squareId: id }).ok).toBe(true);
  });
  it("is empty for others and after game end", () => {
    expect(mortgageOptions(st(), "p2")).toEqual({ mortgage: [], redeem: [] });
    expect(mortgageOptions(st({ winners: ["p1"] }), "p1")).toEqual({ mortgage: [], redeem: [] });
  });
});

describe("mortgage and redeem phases", () => {
  const auction = {
    square: 9,
    highBid: 0,
    highBidderId: null,
    bidderId: "p1",
    passedIds: [],
  };
  const buy = st({ turnPhase: "buy", mortgaged: ["feld-3"] });
  const inAuction = st({ turnPhase: "auction", auction, mortgaged: ["feld-3"] });
  it("refuses mortgage and redeem in buy and auction", () => {
    for (const s of [buy, inAuction]) {
      expect(act(s, { type: "mortgage", squareId: "feld-1" })).toEqual({
        ok: false,
        code: "WRONG_PHASE",
      });
      expect(act(s, { type: "redeem", squareId: "feld-3" })).toEqual({
        ok: false,
        code: "WRONG_PHASE",
      });
      expect(mortgageOptions(s, "p1")).toEqual({ mortgage: [], redeem: [] });
    }
  });
});
