import { describe, expect, it } from "vitest";
import { applyAction, applyHostAction, getBoard, viewFor } from "./index.js";
import type { Action, GameEvent, GameState } from "./index.js";
import { liquidationValue } from "./debt.js";
import { transferBankruptcy } from "./economy.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";

const board = getBoard("testhafen")!;
const hafen = (spec: StateSpec = {}) => makeState({ boardId: "testhafen", ...spec });
const act = (s: GameState, a: Action, faces: number[] = [], who = "p1") =>
  applyAction(s, who, a, createDiceRng(faces));
const ok = (r: ReturnType<typeof act>) => {
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};
const roll = (s: GameState, a: number, b: number, extra: number[] = []) =>
  ok(act(s, { type: "rollDice" }, [a, b, ...extra]));
const types = (events: GameEvent[]) => events.map((e) => e.type);

const FERRIES = ["anleger-2", "anleger-5", "anleger-8", "anleger-13"];

describe("ferry purchase", () => {
  it("offers a free ferry at its price; buy and decline", () => {
    const r = roll(hafen({ positions: { p1: 0 } }), 1, 1);
    expect(r.state.positions.p1).toBe(2);
    expect(r.events).toContainEqual({
      type: "propertyOffered",
      playerId: "p1",
      square: 2,
      price: 200,
    });
    expect(r.state.turnPhase).toBe("buy");
    const bought = ok(act(r.state, { type: "buyProperty" }));
    expect(bought.state.owners["anleger-2"]).toBe("p1");
    expect(bought.state.money.p1).toBe(1300);
    const declined = ok(act(r.state, { type: "declineProperty" }));
    expect(declined.state.auction).not.toBeNull();
    expect(declined.state.owners["anleger-2"]).toBeUndefined();
  });
});

describe("ferry rent", () => {
  it.each([
    [1, 25],
    [2, 50],
    [3, 100],
    [4, 200],
  ])("owner with %i ferries gets %i", (count, rent) => {
    const owners: Record<string, string> = {};
    for (const id of FERRIES.slice(0, count)) owners[id] = "p2";
    // p1 lands on the first ferry the owner holds.
    const r = roll(hafen({ owners, positions: { p1: 0 } }), 1, 1);
    expect(r.state.money.p1).toBe(1500 - rent);
    expect(r.state.money.p2).toBe(1500 + rent);
    const t = types(r.events);
    expect(t.indexOf("ferryRent")).toBeGreaterThanOrEqual(0);
    expect(t.indexOf("ferryRent")).toBeLessThan(t.indexOf("rentPaid"));
    expect(r.events).toContainEqual({
      type: "ferryRent",
      playerId: "p1",
      ownerId: "p2",
      square: 2,
      owned: count,
      baseRent: rent,
      multiplier: 1,
      amount: rent,
    });
  });
  it("a mortgaged ferry is waived but counts for the owner", () => {
    const s = hafen({
      owners: { "anleger-2": "p2", "anleger-5": "p2" },
      mortgaged: ["anleger-2"],
    });
    const waived = roll(s, 1, 1);
    expect(types(waived.events)).toContain("rentWaived");
    expect(types(waived.events)).not.toContain("ferryRent");
    expect(waived.state.money).toEqual(s.money);
    const paid = roll({ ...s, positions: { p1: 3 } }, 1, 1);
    expect(paid.state.positions.p1).toBe(5);
    expect(paid.state.money.p1).toBe(1450);
  });
  it("own ferry costs nothing", () => {
    const r = roll(hafen({ owners: { "anleger-2": "p1" } }), 1, 1);
    expect(r.state.money.p1).toBe(1500);
    expect(r.state.turnPhase).toBe("roll");
    expect(types(r.events)).not.toContain("ferryRent");
  });
});

describe("utility rent", () => {
  it("one utility pays dice total x 4", () => {
    const r = roll(hafen({ owners: { "werk-6": "p2" } }), 2, 4);
    expect(r.state.money.p1).toBe(1476);
    expect(r.events).toContainEqual({
      type: "utilityRent",
      playerId: "p1",
      ownerId: "p2",
      square: 6,
      total: 6,
      multiplier: 4,
      amount: 24,
    });
  });
  it("both utilities (one mortgaged) pay x 10", () => {
    const r = roll(
      hafen({ owners: { "werk-6": "p2", "werk-10": "p2" }, mortgaged: ["werk-10"] }),
      2,
      4,
    );
    expect(r.state.money.p1).toBe(1440);
  });
  it("a mortgaged utility is waived", () => {
    const r = roll(hafen({ owners: { "werk-6": "p2" }, mortgaged: ["werk-6"] }), 2, 4);
    expect(types(r.events)).toContain("rentWaived");
    expect(r.state.money.p1).toBe(1500);
  });
});

describe("tax", () => {
  it("pays the bank at once", () => {
    const r = roll(hafen(), 1, 2);
    expect(r.state.money.p1).toBe(1400);
    expect(r.events).toContainEqual({
      type: "taxPaid",
      playerId: "p1",
      square: 3,
      amount: 100,
      toPot: false,
    });
  });
  it("after a double the phase is roll", () => {
    const r = roll(hafen({ positions: { p1: 1 } }), 1, 1);
    expect(r.state.positions.p1).toBe(3);
    expect(r.state.turnPhase).toBe("roll");
  });
  it("bankrupts at once without assets", () => {
    const r = roll(hafen({ money: { p1: 1500 } }), 5, 6);
    expect(r.state.positions.p1).toBe(11);
    expect(r.state.bankruptPlayerIds).toContain("p1");
    expect(r.events).toContainEqual(
      expect.objectContaining({ type: "bankrupt", playerId: "p1", creditorIds: [] }),
    );
  });
  it("becomes a debt when assets can cover it", () => {
    const r = roll(
      hafen({ money: { p1: 2900 }, owners: { "anleger-2": "p1", "anleger-5": "p1" } }),
      5,
      6,
    );
    expect(r.state.turnPhase).toBe("debt");
    expect(r.state.debts[0]).toMatchObject({
      reason: "tax",
      creditors: [{ playerId: null, amount: 3000 }],
    });
  });
});

describe("mortgage, redeem, building", () => {
  it("ferry 100/110, utility 75/83, no building", () => {
    let s = hafen({ owners: { "anleger-2": "p1", "werk-6": "p1" } });
    s = ok(act(s, { type: "mortgage", squareId: "anleger-2" })).state;
    expect(s.money.p1).toBe(1600);
    s = ok(act(s, { type: "mortgage", squareId: "werk-6" })).state;
    expect(s.money.p1).toBe(1675);
    s = ok(act(s, { type: "redeem", squareId: "anleger-2" })).state;
    expect(s.money.p1).toBe(1565);
    s = ok(act(s, { type: "redeem", squareId: "werk-6" })).state;
    expect(s.money.p1).toBe(1482);
    expect(act(s, { type: "build", squareId: "anleger-2" })).toEqual({
      ok: false,
      code: "UNKNOWN_SQUARE",
    });
    expect(act(s, { type: "sellBuilding", squareId: "anleger-2" })).toEqual({
      ok: false,
      code: "UNKNOWN_SQUARE",
    });
  });
});

describe("viewFor", () => {
  it("exposes ferry and utility data", () => {
    const s = hafen({ owners: { "anleger-2": "p1", "werk-6": "p1", "feld-1": "p2" } });
    const v = viewFor(s, "p1");
    expect(v.ferryRents).toEqual([25, 50, 100, 200]);
    expect(v.utilityMultipliers).toEqual([4, 10]);
    expect(v.utilityFactors).toEqual({ "werk-6": 4 });
    expect(v.rents["anleger-2"]).toBe(25);
    expect(v.rents["werk-6"]).toBeUndefined();
    expect(v.terms["anleger-2"]).toEqual({ mortgage: 100, redeem: 110, sell: 0 });
    expect(v.allowed.mortgage).toContain("anleger-2");
    const offer = viewFor(hafen({ turnPhase: "buy", positions: { p1: 2 } }), "p1");
    expect(offer.allowed.buyProperty).toBe(true);
  });
});

describe("bankruptcy and removal", () => {
  it("passes ferries to a player creditor; a mortgaged ferry pays 10 interest", () => {
    const s = hafen({
      money: { p1: 0 },
      owners: { "anleger-2": "p1", "anleger-5": "p1" },
      mortgaged: ["anleger-5"],
    });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(s, board, "p1", ["p2"], false, events);
    expect(r.owners).toEqual({ "anleger-2": "p2", "anleger-5": "p2" });
    expect(r.money.p2).toBe(1490);
    expect(events).toContainEqual({
      type: "mortgageInterestPaid",
      playerId: "p2",
      square: 5,
      amount: 10,
    });
  });
  it("queues ferries and utilities for the auction in board order", () => {
    const s = hafen({
      money: { p1: 0 },
      owners: { "werk-6": "p1", "anleger-5": "p1", "anleger-2": "p1" },
    });
    const r = transferBankruptcy(s, board, "p1", [], false, []);
    expect(r.auctionQueue).toEqual([2, 5, 6]);
  });
  it("removePlayer frees ferries and clears their mortgage", () => {
    const s = hafen({ owners: { "anleger-2": "p2", "werk-6": "p2" }, mortgaged: ["anleger-2"] });
    const r = applyHostAction(s, { type: "removePlayer", playerId: "p2" }, createDiceRng([]));
    if (!r.ok) throw new Error(r.code);
    expect(r.state.owners).toEqual({});
    expect(r.state.mortgaged).toEqual([]);
  });
  it("liquidationValue counts ferry mortgage values", () => {
    const s = hafen({
      owners: { "anleger-2": "p1", "anleger-5": "p1", "werk-6": "p1" },
      mortgaged: ["anleger-5"],
    });
    expect(liquidationValue(s, board, "p1")).toBe(100 + 75);
  });
});

describe("moveToNearest cards", () => {
  it("th-anleger from 7: free gives an offer on 8, owned pays double", () => {
    const free = roll(hafen({ positions: { p1: 4 } }), 1, 2);
    expect(free.state.positions.p1).toBe(8);
    expect(free.events).toContainEqual({
      type: "propertyOffered",
      playerId: "p1",
      square: 8,
      price: 200,
    });
    const owned = roll(hafen({ positions: { p1: 4 }, owners: { "anleger-8": "p2" } }), 1, 2);
    expect(owned.state.money.p1).toBe(1450);
    expect(owned.events).toContainEqual({
      type: "ferryRent",
      playerId: "p1",
      ownerId: "p2",
      square: 8,
      owned: 1,
      baseRent: 25,
      multiplier: 2,
      amount: 50,
    });
  });
  it("th-anleger from 15 wraps to 2 and pays the start bonus", () => {
    const r = roll(hafen({ positions: { p1: 11 } }), 1, 3);
    expect(r.state.positions.p1).toBe(2);
    expect(r.events).toContainEqual({ type: "passedStart", playerId: "p1", amount: 200 });
  });
  it("th-werk from 7 re-rolls and pays 10 x the new total", () => {
    const base = hafen({ positions: { p1: 4 }, owners: { "werk-10": "p2" } });
    const s: GameState = {
      ...base,
      secret: { ...base.secret, decks: { hafenkarten: ["th-werk", "th-anleger"] } },
    };
    const r = roll(s, 1, 2, [3, 4]);
    expect(r.events).toContainEqual({
      type: "utilityDiceRolled",
      playerId: "p1",
      dice: [3, 4],
      total: 7,
    });
    expect(r.events).toContainEqual(
      expect.objectContaining({ type: "utilityRent", total: 7, multiplier: 10, amount: 70 }),
    );
    expect(r.state.money.p1).toBe(1430);
    expect(r.state.lastRoll?.total).toBe(3);
  });
  describe("review follow-ups", () => {
    const werkDeck = (spec: StateSpec): GameState => {
      const base = hafen(spec);
      return {
        ...base,
        secret: { ...base.secret, decks: { hafenkarten: ["th-werk", "th-anleger"] } },
      };
    };
    it("th-werk on a free utility offers it without a utility re-roll", () => {
      const rng = createDiceRng([1, 2]);
      const r = applyAction(werkDeck({ positions: { p1: 4 } }), "p1", { type: "rollDice" }, rng);
      if (!r.ok) throw new Error(r.code);
      expect(r.state.positions.p1).toBe(10);
      expect(r.state.turnPhase).toBe("buy");
      expect(types(r.events)).not.toContain("utilityDiceRolled");
      expect(r.events).toContainEqual({
        type: "propertyOffered",
        playerId: "p1",
        square: 10,
        price: 150,
      });
      expect(rng.remaining()).toBe(0);
    });
    it("th-werk on the player's own utility does nothing", () => {
      const s = werkDeck({ positions: { p1: 4 }, owners: { "werk-10": "p1" } });
      const rng = createDiceRng([1, 2]);
      const r = applyAction(s, "p1", { type: "rollDice" }, rng);
      if (!r.ok) throw new Error(r.code);
      expect(r.state.positions.p1).toBe(10);
      expect(types(r.events)).not.toContain("utilityDiceRolled");
      expect(types(r.events)).not.toContain("utilityRent");
      expect(r.state.money).toEqual(s.money);
      expect(rng.remaining()).toBe(0);
    });
    it("th-anleger on a mortgaged foreign ferry is waived; own ferry is free", () => {
      const foreign = roll(
        hafen({ positions: { p1: 4 }, owners: { "anleger-8": "p2" }, mortgaged: ["anleger-8"] }),
        1,
        2,
      );
      expect(foreign.state.positions.p1).toBe(8);
      expect(types(foreign.events)).toContain("rentWaived");
      expect(types(foreign.events)).not.toContain("ferryRent");
      expect(foreign.state.money).toEqual(hafen().money);
      const own = roll(hafen({ positions: { p1: 4 }, owners: { "anleger-8": "p1" } }), 1, 2);
      expect(own.state.positions.p1).toBe(8);
      expect(types(own.events)).not.toContain("ferryRent");
      expect(own.state.money).toEqual(hafen().money);
    });
    it("declining a utility offer starts an auction", () => {
      const offer = roll(hafen({ positions: { p1: 8 } }), 1, 1);
      expect(offer.state.positions.p1).toBe(10);
      expect(offer.state.turnPhase).toBe("buy");
      const declined = ok(act(offer.state, { type: "declineProperty" }));
      expect(types(declined.events)).toContain("auctionStarted");
      expect(declined.state.auction).not.toBeNull();
    });
    it("bankruptcy to a player creditor passes a mortgaged utility and charges interest", () => {
      const s = hafen({
        money: { p1: 0 },
        owners: { "werk-6": "p1", "werk-10": "p1" },
        mortgaged: ["werk-6"],
      });
      const events: GameEvent[] = [];
      const r = transferBankruptcy(s, board, "p1", ["p2"], false, events);
      expect(r.owners).toEqual({ "werk-6": "p2", "werk-10": "p2" });
      expect(r.money.p2).toBe(1492);
      expect(events).toContainEqual({
        type: "mortgageInterestPaid",
        playerId: "p2",
        square: 6,
        amount: 8,
      });
    });
  });
});
