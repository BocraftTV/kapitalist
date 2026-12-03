import { describe, expect, it } from "vitest";
import { applyAction, getBoard, viewFor } from "./index.js";
import type { Action, GameState } from "./index.js";
import { supplyLeft } from "./building.js";
import { liquidationValue } from "./debt.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";

const board = getBoard("testbrett")!;
const act = (s: GameState, id: string, a: Action) => applyAction(s, id, a, createDiceRng([]));
const ok = (r: ReturnType<typeof act>) => {
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};
const sell5: Action = { type: "sellBuilding", squareId: "feld-5" };
const sell7: Action = { type: "sellBuilding", squareId: "feld-7" };
// Eight houses of four on foreign squares use up the whole house supply.
const filler = { a: 4, b: 4, c: 4, d: 4, e: 4, f: 4, g: 4, h: 4 };
const debtSpec = (extra: StateSpec = {}) =>
  makeState({
    owners: { "feld-5": "p1", "feld-7": "p1" },
    turnPhase: "debt",
    debts: [{ debtorId: "p1", creditors: [{ playerId: null, amount: 9999 }], reason: "jailFee" }],
    resume: { type: "phase", phase: "end" },
    ...extra,
  });
const sell = board.groups.find((g) => g.id === "gruppe-2")!.houseCost / 2;

describe("whole hotel sale in the debt phase", () => {
  it("sells the hotel whole when fewer than 4 houses are in supply", () => {
    const s = debtSpec({ buildings: { "feld-5": 5, "feld-7": 5, ...filler } });
    const before = supplyLeft(s);
    expect(before.houses).toBe(0);
    const r = ok(act(s, "p1", sell5));
    expect(r.state.buildings["feld-5"]).toBeUndefined();
    expect(r.state.money.p1).toBe(1500 + 5 * sell);
    const after = supplyLeft(r.state);
    expect(after.houses).toBe(before.houses);
    expect(after.hotels).toBe(before.hotels + 1);
    expect(r.events[0]).toMatchObject({
      type: "buildingSold",
      square: 5,
      from: 5,
      level: 0,
      refund: 5 * sell,
    });
  });

  it("breaks the hotel down to 4 houses with at least 4 houses in supply", () => {
    const s = debtSpec({ buildings: { "feld-5": 5, "feld-7": 5 } });
    const r = ok(act(s, "p1", sell5));
    expect(r.state.buildings["feld-5"]).toBe(4);
    expect(r.state.money.p1).toBe(1500 + sell);
    expect(r.events[0]).toMatchObject({ type: "buildingSold", from: 5, level: 4 });
  });

  it("keeps NO_SUPPLY outside the debt phase", () => {
    for (const turnPhase of ["roll", "end"] as const) {
      const s = makeState({
        owners: { "feld-5": "p1", "feld-7": "p1" },
        turnPhase,
        buildings: { "feld-5": 5, "feld-7": 5, ...filler },
      });
      expect(act(s, "p1", sell5)).toEqual({ ok: false, code: "NO_SUPPLY" });
    }
  });

  it("still sells evenly", () => {
    const s = debtSpec({ buildings: { "feld-5": 5, "feld-7": 4, ...filler } });
    expect(act(s, "p1", sell7)).toEqual({ ok: false, code: "UNEVEN_BUILDING" });
    const t = debtSpec({ buildings: { "feld-5": 4, "feld-7": 5, ...filler } });
    expect(act(t, "p1", sell5)).toEqual({ ok: false, code: "UNEVEN_BUILDING" });
  });

  it("lists the hotel in allowed.sellBuilding of the debtor", () => {
    const s = debtSpec({ buildings: { "feld-5": 5, "feld-7": 5, ...filler } });
    expect(viewFor(s, "p1").allowed.sellBuilding).toEqual(["feld-5", "feld-7"]);
    expect(viewFor(s, "p2").allowed.sellBuilding).toEqual([]);
  });
});

describe("liquidation consistency with hotels", () => {
  // p1 lands on feld-1 (owned by p2, rent 4000) and owns a group of two hotels.
  const rentSpec = (money: number) =>
    makeState({
      positions: { p1: 13 },
      money: { p1: money },
      owners: { "feld-1": "p2", "feld-5": "p1", "feld-7": "p1" },
      buildings: { "feld-5": 5, "feld-7": 5, ...filler },
    });
  const rollIt = (s: GameState) =>
    applyAction(s, "p1", { type: "rollDice" }, createDiceRng([1, 3]));

  it("raises exactly the liquidation value and then pays the debt", () => {
    const s0 = rentSpec(3700);
    const liquidation = liquidationValue(s0, board, "p1");
    expect(liquidation).toBeGreaterThanOrEqual(250);
    const s = ok(rollIt(s0)).state;
    expect(s.turnPhase).toBe("debt");
    let cur = ok(act(s, "p1", sell5)).state;
    cur = ok(act(cur, "p1", sell7)).state;
    cur = ok(act(cur, "p1", { type: "mortgage", squareId: "feld-5" })).state;
    cur = ok(act(cur, "p1", { type: "mortgage", squareId: "feld-7" })).state;
    expect(cur.money.p1).toBe(3700 + 200 + liquidation);
    expect(liquidationValue(cur, board, "p1")).toBe(0);
    const paid = ok(act(cur, "p1", { type: "payDebt" }));
    expect(paid.state.debts).toEqual([]);
    expect(paid.state.money.p2).toBe(1500 + 4000);
  });

  it("goes bankrupt at once when cash plus liquidation is not enough", () => {
    const r = ok(rollIt(rentSpec(100)));
    expect(r.state.bankruptPlayerIds).toEqual(["p1"]);
    expect(r.state.debts).toEqual([]);
    const sales = r.events.filter((e) => e.type === "buildingSold");
    expect(sales.length).toBe(2);
    for (const e of sales) expect(e).toMatchObject({ from: 5, level: 0 });
  });
});
