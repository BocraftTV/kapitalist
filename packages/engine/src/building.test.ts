import { describe, expect, it } from "vitest";
import { applyAction, getBoard, viewFor } from "./index.js";
import { buildingOptions, supplyLeft } from "./building.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";
import type { Action, GameState } from "./index.js";

const board = getBoard("testbrett")!;
const group2 = { "feld-5": "p1", "feld-7": "p1" };
const rng = createDiceRng([1, 2]);
const act = (s: GameState, id: string, action: Action) => applyAction(s, id, action, rng);
const code = (s: GameState, id: string, action: Action) => {
  const r = act(s, id, action);
  return r.ok ? "ok" : r.code;
};
const spec = (extra: StateSpec = {}) => makeState({ owners: group2, ...extra });
const cost = board.groups.find((g) => g.id === "gruppe-2")!.houseCost;
const b5: Action = { type: "build", squareId: "feld-5" };
const b7: Action = { type: "build", squareId: "feld-7" };
const s5: Action = { type: "sellBuilding", squareId: "feld-5" };
const s7: Action = { type: "sellBuilding", squareId: "feld-7" };

describe("build", () => {
  it("builds a level, pays the cost and logs the event", () => {
    const r = act(spec(), "p1", b5);
    if (!r.ok) throw new Error(r.code);
    expect(r.state.buildings["feld-5"]).toBe(1);
    expect(r.state.money.p1).toBe(1500 - cost);
    expect(r.events[0]).toMatchObject({ type: "buildingBought", square: 5, level: 1, cost });
  });

  it("builds evenly", () => {
    const s = spec({ buildings: { "feld-5": 1 } });
    expect(code(s, "p1", b5)).toBe("UNEVEN_BUILDING");
    expect(code(s, "p1", b7)).toBe("ok");
  });

  it("works in phase end and in jail", () => {
    expect(code(spec({ turnPhase: "end" }), "p1", b5)).toBe("ok");
    expect(code(spec({ jail: { p1: 0 } }), "p1", b5)).toBe("ok");
  });

  it("refuses wrong phases", () => {
    expect(code(spec({ turnPhase: "buy" }), "p1", b5)).toBe("WRONG_PHASE");
    const debt = spec({
      turnPhase: "debt",
      debts: [{ debtorId: "p1", creditors: [{ playerId: null, amount: 9999 }], reason: "jailFee" }],
      resume: { type: "phase", phase: "end" },
    });
    expect(code(debt, "p1", b5)).toBe("WRONG_PHASE");
  });

  it("reaches every other error code", () => {
    expect(code(spec(), "p1", { type: "build", squareId: "nope" })).toBe("UNKNOWN_SQUARE");
    expect(code(spec(), "p1", { type: "build", squareId: "feld-0" })).toBe("UNKNOWN_SQUARE");
    expect(code(spec(), "p1", { type: "build", squareId: "feld-1" })).toBe("NOT_OWNER");
    expect(code(spec({ owners: { "feld-5": "p1", "feld-7": "p2" } }), "p1", b5)).toBe(
      "GROUP_INCOMPLETE",
    );
    expect(code(spec({ mortgaged: ["feld-7"] }), "p1", b5)).toBe("GROUP_MORTGAGED");
    expect(code(spec({ buildings: { "feld-5": 5, "feld-7": 5 } }), "p1", b5)).toBe("MAX_LEVEL");
    expect(code(spec({ money: { p1: cost - 1 } }), "p1", b5)).toBe("NOT_ENOUGH_MONEY");
  });

  it("respects the house supply of 32", () => {
    const s = spec({ buildings: { "feld-5": 3, "feld-7": 3, "feld-1": 0 } });
    // 26 more houses elsewhere leaves exactly 0; use other groups' squares.
    const crafted = {
      ...s,
      buildings: { ...s.buildings, "feld-9": 4, "feld-11": 4, x1: 4, x2: 4, x3: 4, x4: 4, x5: 2 },
    };
    expect(supplyLeft(crafted).houses).toBe(0);
    expect(code(crafted, "p1", b5)).toBe("NO_SUPPLY");
  });

  it("respects the hotel supply of 12", () => {
    const hotels: Record<string, number> = {};
    for (let i = 0; i < 12; i++) hotels[`h${i}`] = 5;
    const s = spec({ buildings: { ...hotels, "feld-5": 4, "feld-7": 4 } });
    expect(supplyLeft(s).hotels).toBe(0);
    expect(code(s, "p1", b5)).toBe("NO_SUPPLY");
  });

  it("builds a hotel and returns 4 houses to the supply", () => {
    const s = spec({ buildings: { "feld-5": 4, "feld-7": 4 } });
    const before = supplyLeft(s);
    const r = act(s, "p1", b5);
    if (!r.ok) throw new Error(r.code);
    expect(r.state.buildings["feld-5"]).toBe(5);
    expect(supplyLeft(r.state)).toEqual({ houses: before.houses + 4, hotels: before.hotels - 1 });
  });

  it("rejects an inactive player", () => {
    expect(code(spec(), "p2", b5)).toBe("NOT_YOUR_TURN");
  });
});

describe("sellBuilding", () => {
  it("sells the highest level evenly and refunds half", () => {
    const s = spec({ buildings: { "feld-5": 2, "feld-7": 1 } });
    expect(code(s, "p1", s7)).toBe("UNEVEN_BUILDING");
    const r = act(s, "p1", s5);
    if (!r.ok) throw new Error(r.code);
    expect(r.state.buildings["feld-5"]).toBe(1);
    expect(r.state.money.p1).toBe(1500 + cost / 2);
    expect(r.events[0]).toMatchObject({ type: "buildingSold", square: 5, from: 2, level: 1 });
  });

  it("removes the entry at level 0 and reports NO_BUILDING and NOT_OWNER", () => {
    const r = act(spec({ buildings: { "feld-5": 1 } }), "p1", s5);
    if (!r.ok) throw new Error(r.code);
    expect(r.state.buildings["feld-5"]).toBeUndefined();
    expect(code(spec(), "p1", s5)).toBe("NO_BUILDING");
    expect(code(spec(), "p1", { type: "sellBuilding", squareId: "feld-1" })).toBe("NOT_OWNER");
    expect(code(spec(), "p1", { type: "sellBuilding", squareId: "nope" })).toBe("UNKNOWN_SQUARE");
    expect(code(spec({ turnPhase: "buy" }), "p1", s5)).toBe("WRONG_PHASE");
  });

  it("turns a hotel into 4 houses, refused without 4 houses in supply", () => {
    const s = spec({ buildings: { "feld-5": 5, "feld-7": 5 } });
    const r = act(s, "p1", s5);
    if (!r.ok) throw new Error(r.code);
    expect(r.state.buildings["feld-5"]).toBe(4);
    const crafted = spec({
      buildings: { "feld-5": 5, "feld-7": 5, a: 4, b: 4, c: 4, d: 4, e: 4, f: 4, g: 4, h: 4 },
    });
    expect(supplyLeft(crafted).houses).toBe(0);
    expect(code(crafted, "p1", s5)).toBe("NO_SUPPLY");
  });

  it("lets a non-active current debtor sell in phase debt", () => {
    const s = makeState({
      owners: group2,
      active: "p2",
      turnPhase: "debt",
      buildings: { "feld-5": 1 },
      debts: [{ debtorId: "p1", creditors: [{ playerId: null, amount: 9999 }], reason: "jailFee" }],
      resume: { type: "phase", phase: "end" },
    });
    expect(code(s, "p1", s5)).toBe("ok");
    expect(code(s, "p2", s5)).toBe("NOT_YOUR_TURN");
  });
});

describe("buildingOptions", () => {
  it("matches apply exactly", () => {
    const states = [
      spec(),
      spec({ buildings: { "feld-5": 1 } }),
      spec({ buildings: { "feld-5": 5, "feld-7": 5 } }),
      spec({ money: { p1: cost - 1 } }),
      spec({ mortgaged: ["feld-7"] }),
      spec({ turnPhase: "buy" }),
      spec({ turnPhase: "end" }),
    ];
    for (const s of states) {
      for (const id of ["p1", "p2"]) {
        const o = buildingOptions(s, id);
        for (const sq of board.squares) {
          expect(o.build.includes(sq.id)).toBe(
            code(s, id, { type: "build", squareId: sq.id }) === "ok",
          );
          expect(o.sellBuilding.includes(sq.id)).toBe(
            code(s, id, { type: "sellBuilding", squareId: sq.id }) === "ok",
          );
        }
      }
    }
  });

  it("is exposed in the view", () => {
    expect(viewFor(spec(), "p1").allowed.build).toEqual(["feld-5", "feld-7"]);
  });
});

describe("building phases", () => {
  const auction = { square: 9, highBid: 0, highBidderId: null, bidderId: "p1", passedIds: [] };
  it("refuses build and sell in buy and auction", () => {
    for (const extra of [
      { turnPhase: "buy" as const },
      { turnPhase: "auction" as const, auction },
    ]) {
      const s = spec({ buildings: { "feld-5": 1, "feld-7": 1 }, ...extra });
      expect(code(s, "p1", b5)).toBe("WRONG_PHASE");
      expect(code(s, "p1", s5)).toBe("WRONG_PHASE");
      expect(buildingOptions(s, "p1")).toEqual({ build: [], sellBuilding: [] });
    }
  });
});
