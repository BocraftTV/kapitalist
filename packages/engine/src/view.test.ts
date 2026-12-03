import { describe, expect, it } from "vitest";
import { actorOf } from "./actor.js";
import { JAIL_FEE, applyAction, viewFor } from "./index.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";

function keys(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => keys(x, out));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      out.push(k);
      keys(x, out);
    }
  return out;
}

describe("viewFor auction fields", () => {
  it("never exposes discards", () => {
    const s = makeState();
    s.secret.discards.testkarten = ["x"];
    expect(keys(viewFor(s, "p1"))).not.toContain("discards");
  });
  it("copies the auction and counts jail cards", () => {
    const s = makeState({
      turnPhase: "auction",
      auction: { square: 1, highBid: 0, highBidderId: null, bidderId: "p2", passedIds: [] },
      jailCards: { p1: ["a"] },
    });
    const v = viewFor(s, "p1");
    expect(v.auction).toMatchObject({ square: 1, bidderId: "p2" });
    expect(v.jailCards).toEqual({ p1: 1 });
  });
});

describe("viewFor trade fields", () => {
  const side = (money: number, squares: string[] = []) => ({ money, squares, jailCards: 0 });
  const open = (extra = {}) =>
    makeState({
      turnPhase: "trade",
      owners: { "feld-1": "p1", "feld-3": "p2", "feld-5": "p2" },
      mortgaged: ["feld-3"],
      trade: {
        id: 1,
        fromId: "p1",
        toId: "p2",
        offer: side(50, ["feld-1"]),
        request: side(0, ["feld-3"]),
        resumePhase: "roll",
      },
      ...extra,
    });
  it("shows the offer with interest to every viewer and lists tradeable squares", () => {
    for (const id of ["p1", "p2", "p3"]) {
      const v = viewFor(open(), id);
      expect(v.trade).toMatchObject({
        id: 1,
        fromId: "p1",
        toId: "p2",
        interest: { from: 5, to: 0 },
      });
      expect(v.tradeable).toEqual(["feld-1", "feld-3", "feld-5"]);
    }
    expect(viewFor(makeState(), "p1").trade).toBeNull();
    expect(JSON.stringify(viewFor(open(), "p3"))).not.toContain("resumePhase");
  });
  it("hides squares of groups with buildings from tradeable", () => {
    const s = makeState({ owners: { "feld-1": "p1", "feld-3": "p2" }, buildings: { "feld-1": 1 } });
    expect(viewFor(s, "p1").tradeable).toEqual([]);
  });
  it("gives accept and decline to the recipient, withdraw to the proposer", () => {
    const a = viewFor(open(), "p1").allowed;
    const b = viewFor(open(), "p2").allowed;
    const c = viewFor(open(), "p3").allowed;
    expect([a.acceptTrade, a.declineTrade, a.withdrawTrade]).toEqual([false, false, true]);
    expect([b.acceptTrade, b.declineTrade, b.withdrawTrade]).toEqual([true, true, false]);
    expect([c.acceptTrade, c.declineTrade, c.withdrawTrade]).toEqual([false, false, false]);
    for (const x of [a, b, c]) expect(x.proposeTrade).toEqual([]);
  });
  it("disables accept when the interest is unaffordable", () => {
    const b = viewFor(open({ money: { p1: 1500, p2: 1500 } }), "p2").allowed;
    expect(b.acceptTrade).toBe(true);
    const poor = open({ money: { p1: 0, p2: 1500 } });
    poor.trade!.offer = side(0, ["feld-1"]);
    const v = viewFor(poor, "p2").allowed;
    expect([v.acceptTrade, v.declineTrade]).toEqual([false, true]);
  });
  it("offers trading only to the actor and skips dead players", () => {
    const s = makeState({ bankrupt: ["p3"] });
    expect(viewFor(s, "p1").allowed.proposeTrade).toEqual(["p2"]);
    expect(viewFor(s, "p2").allowed.proposeTrade).toEqual([]);
    expect(viewFor(makeState({ turnPhase: "buy" }), "p1").allowed.proposeTrade).toEqual([]);
    expect(viewFor(makeState({ winners: ["p1"] }), "p1").allowed.proposeTrade).toEqual([]);
  });
});

describe("viewFor", () => {
  it("has no secret and no stateVersion key", () => {
    const all = keys(viewFor(makeState(), "p1"));
    expect(all).not.toContain("secret");
    expect(all).not.toContain("stateVersion");
    expect(all).not.toContain("decks");
  });
  it("counts decks", () => {
    const s = makeState();
    s.secret.decks.testkarten = ["a", "b", "c"];
    expect(viewFor(s, "p1").deckCounts).toEqual({ testkarten: 3 });
  });
  it("leaks no card ids and no secret", () => {
    const s = makeState();
    s.secret.decks.testkarten = ["card-a", "card-b", "card-c"];
    const json = JSON.stringify(viewFor(s, "p1"));
    for (const id of ["card-a", "card-b", "card-c", "secret"]) expect(json).not.toContain(id);
    expect(json).toContain("deckCounts");
  });
  it("computes allowed", () => {
    const none = {
      rollDice: false,
      endTurn: false,
      buyProperty: false,
      declineProperty: false,
      payJailFee: false,
      build: [],
      sellBuilding: [],
      mortgage: [],
      redeem: [],
      payDebt: false,
      declareBankruptcy: false,
      bid: false,
      passAuction: false,
      useJailCard: false,
      proposeTrade: [],
      acceptTrade: false,
      declineTrade: false,
      withdrawTrade: false,
    };
    expect(viewFor(makeState(), "p1").allowed).toEqual({
      ...none,
      rollDice: true,
      proposeTrade: ["p2", "p3"],
    });
    expect(viewFor(makeState({ turnPhase: "end" }), "p1").allowed).toEqual({
      ...none,
      endTurn: true,
      proposeTrade: ["p2", "p3"],
    });
    expect(viewFor(makeState(), "p2").allowed).toEqual(none);
    expect(viewFor(makeState({ removed: ["p1"] }), "p1").allowed).toEqual(none);
    expect(viewFor(makeState({ bankrupt: ["p1"] }), "p1").allowed).toEqual(none);
    expect(viewFor(makeState({ winners: ["p2"] }), "p1").allowed).toEqual(none);
  });
  it("computes allowed in the buy phase", () => {
    const spec = { turnPhase: "buy", positions: { p1: 7 } } as const;
    expect(viewFor(makeState(spec), "p1").allowed).toEqual({
      rollDice: false,
      endTurn: false,
      buyProperty: true,
      declineProperty: true,
      payJailFee: false,
      build: [],
      sellBuilding: [],
      mortgage: [],
      redeem: [],
      payDebt: false,
      declareBankruptcy: false,
      bid: false,
      passAuction: false,
      useJailCard: false,
      proposeTrade: [],
      acceptTrade: false,
      declineTrade: false,
      withdrawTrade: false,
    });
    const poor = viewFor(makeState({ ...spec, money: { p1: 10 } }), "p1");
    expect(poor.allowed.buyProperty).toBe(false);
    expect(poor.allowed.declineProperty).toBe(true);
    expect(viewFor(makeState(spec), "p2").allowed.buyProperty).toBe(false);
  });
  it("computes allowed for jail", () => {
    const jailed = { jail: { p1: 1 }, positions: { p1: 4 } };
    const v = viewFor(makeState(jailed), "p1");
    expect(v.allowed.payJailFee).toBe(true);
    expect(v.allowed.rollDice).toBe(true);
    expect(
      viewFor(makeState({ ...jailed, money: { p1: JAIL_FEE - 1 } }), "p1").allowed.payJailFee,
    ).toBe(false);
    expect(viewFor(makeState({ ...jailed, turnPhase: "end" }), "p1").allowed.payJailFee).toBe(
      false,
    );
    expect(viewFor(makeState(), "p1").allowed.payJailFee).toBe(false);
  });
  it("exposes offerSquare, jailFee and the public records", () => {
    expect(viewFor(makeState(), "p1").offerSquare).toBeNull();
    const s = makeState({
      turnPhase: "buy",
      positions: { p1: 7 },
      owners: { "feld-1": "p2" },
      jail: { p3: 2 },
      bankrupt: [],
      doublesInTurn: 1,
    });
    const v = viewFor(s, "p2");
    expect(v.offerSquare).toBe(7);
    expect(v.jailFee).toBe(JAIL_FEE);
    expect(v.owners).toEqual({ "feld-1": "p2" });
    expect(v.jail).toEqual({ p3: 2 });
    expect(v.money).toEqual({ p1: 1500, p2: 1500, p3: 1500 });
    expect(v.doublesInTurn).toBe(1);
    expect(v.bankruptPlayerIds).toEqual([]);
  });
  it("shares no references with the state", () => {
    const s = makeState();
    s.lastRoll = { seq: 1, playerId: "p1", dice: [1, 2], total: 3, from: 0, to: 3 };
    const v = viewFor(s, "p1");
    expect(v.playerOrder).not.toBe(s.playerOrder);
    expect(v.positions).not.toBe(s.positions);
    expect(v.removedPlayerIds).not.toBe(s.removedPlayerIds);
    expect(v.winnerIds).not.toBe(s.winnerIds);
    expect(v.lastRoll).not.toBe(s.lastRoll);
    expect(v.lastRoll!.dice).not.toBe(s.lastRoll.dice);
    expect(v.bankruptPlayerIds).not.toBe(s.bankruptPlayerIds);
    expect(v.money).not.toBe(s.money);
    expect(v.owners).not.toBe(s.owners);
    expect(v.jail).not.toBe(s.jail);
    v.positions.p1 = 9;
    v.money.p1 = 1;
    expect(s.positions.p1).toBe(0);
    expect(s.money.p1).toBe(1500);
  });
  it("carries the new fields", () => {
    const s = makeState({
      owners: { "feld-1": "p1" },
      buildings: { "feld-1": 2 },
      mortgaged: ["feld-3"],
    });
    const v = viewFor(s, "p1");
    expect(v.buildings).toEqual({ "feld-1": 2 });
    expect(v.mortgaged).toEqual(["feld-3"]);
    expect(v.interestDue).toEqual([]);
    expect(v.supply).toEqual({ houses: 30, hotels: 12 });
    expect(v.debts).toEqual([]);
    expect(v.rents["feld-1"]).toBe(7000); // testbrett buildRents level 2
    expect(v.terms["feld-1"]).toEqual({ mortgage: 50, redeem: 55, sell: expect.any(Number) });
    expect(v.log).toEqual([]);
  });
  it("copies the log instead of sharing it", () => {
    const s = makeState({
      log: [{ seq: 1, event: { type: "turnEnded", playerId: "p1", turn: 1 } }],
    });
    const v = viewFor(s, "p1");
    expect(v.log).toEqual(s.log);
    expect(v.log[0]).not.toBe(s.log[0]);
    expect(v.log[0]!.event).not.toBe(s.log[0]!.event);
    expect(keys(v)).not.toContain("secret");
  });
  it("lets only the current debtor act in the debt phase", () => {
    const s = makeState({
      turnPhase: "debt",
      debts: [{ debtorId: "p2", creditors: [{ playerId: "p1", amount: 100 }], reason: "rent" }],
    });
    expect(actorOf(s)).toBe("p2");
    expect(applyAction(s, "p1", { type: "endTurn" }, createDiceRng([]))).toEqual({
      ok: false,
      code: "NOT_YOUR_TURN",
    });
    expect(viewFor(s, "p1").allowed.endTurn).toBe(false);
    expect(viewFor(s, "p1").debts).toHaveLength(1);
  });
});
