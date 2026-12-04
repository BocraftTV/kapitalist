import { describe, expect, it } from "vitest";
import { actorOf } from "./actor.js";
import { applyAction, getBoard, viewFor } from "./index.js";
import type { Action, GameState, TradeSide } from "./index.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";
import { tradeableSquares, tradeInterest } from "./trade.js";

const rng = createDiceRng([]);
const side = (money = 0, squares: string[] = [], jailCards = 0): TradeSide => ({
  money,
  squares,
  jailCards,
});
const propose = (partnerId: string, offer: TradeSide, request: TradeSide): Action => ({
  type: "proposeTrade",
  partnerId,
  offer,
  request,
});
const act = (s: GameState, id: string, a: Action) => applyAction(s, id, a, rng);
const code = (s: GameState, id: string, a: Action) => {
  const r = act(s, id, a);
  return r.ok ? "ok" : r.code;
};
const ok = (s: GameState, id: string, a: Action) => {
  const r = act(s, id, a);
  if (!r.ok) throw new Error(r.code);
  return r;
};
const owners = { "feld-1": "p1", "feld-3": "p2", "feld-5": "p2" };
const base = (extra: StateSpec = {}) => makeState({ owners, ...extra });
const opened = (
  extra: StateSpec = {},
  offer = side(50, ["feld-1"]),
  request = side(0, ["feld-3"]),
) => ok(base(extra), "p1", propose("p2", offer, request)).state;

function deepFreeze<T>(v: T): T {
  if (typeof v === "object" && v !== null && !Object.isFrozen(v)) {
    Object.freeze(v);
    for (const x of Object.values(v)) deepFreeze(x);
  }
  return v;
}

describe("proposeTrade check order", () => {
  it("1: wrong phase", () => {
    expect(code(base({ turnPhase: "buy" }), "p1", propose("p2", side(5), side()))).toBe(
      "WRONG_PHASE",
    );
    const auction = { square: 1, highBid: 0, highBidderId: null, bidderId: "p1", passedIds: [] };
    expect(
      code(base({ turnPhase: "auction", auction }), "p1", propose("p2", side(5), side())),
    ).toBe("WRONG_PHASE");
  });
  it("2: invalid partner", () => {
    expect(code(base(), "p1", propose("p1", side(5), side()))).toBe("INVALID_PARTNER");
    expect(code(base(), "p1", propose("nobody", side(5), side()))).toBe("INVALID_PARTNER");
    expect(code(base({ removed: ["p2"] }), "p1", propose("p2", side(5), side()))).toBe(
      "INVALID_PARTNER",
    );
    expect(code(base({ bankrupt: ["p2"] }), "p1", propose("p2", side(5), side()))).toBe(
      "INVALID_PARTNER",
    );
  });
  it("3: malformed sides", () => {
    for (const bad of [side(-1), side(1.5), side(0, [], -1), side(0, [], 0.5)])
      expect(code(base(), "p1", propose("p2", bad, side(1)))).toBe("INVALID_TRADE");
    expect(code(base(), "p1", propose("p2", side(0, ["feld-1", "feld-1"]), side()))).toBe(
      "INVALID_TRADE",
    );
    expect(code(base(), "p1", propose("p2", side(0, ["feld-1"]), side(0, ["feld-1"])))).toBe(
      "INVALID_TRADE",
    );
  });
  it("4: empty trade", () => {
    expect(code(base(), "p1", propose("p2", side(), side()))).toBe("EMPTY_TRADE");
  });
  it("5: squares", () => {
    expect(code(base(), "p1", propose("p2", side(0, ["start"]), side()))).toBe("UNKNOWN_SQUARE");
    expect(code(base(), "p1", propose("p2", side(0, ["nope"]), side()))).toBe("UNKNOWN_SQUARE");
    expect(code(base(), "p1", propose("p2", side(0, ["feld-3"]), side()))).toBe("NOT_OWNER");
    expect(code(base(), "p1", propose("p2", side(), side(0, ["feld-1"])))).toBe("NOT_OWNER");
    expect(code(base(), "p1", propose("p2", side(), side(0, ["feld-7"])))).toBe("NOT_OWNER");
  });
  it("5: a group with buildings is blocked, for both sides", () => {
    const s = base({
      owners: { "feld-5": "p1", "feld-7": "p1", "feld-3": "p2" },
      buildings: { "feld-5": 1 },
    });
    expect(code(s, "p1", propose("p2", side(0, ["feld-7"]), side()))).toBe("HAS_BUILDINGS");
    const t = base({ owners: { "feld-5": "p2", "feld-7": "p2" }, buildings: { "feld-7": 2 } });
    expect(code(t, "p1", propose("p2", side(10), side(0, ["feld-5"])))).toBe("HAS_BUILDINGS");
  });
  it("5: offer side first", () => {
    expect(code(base(), "p1", propose("p2", side(0, ["feld-3"]), side(0, ["feld-7"])))).toBe(
      "NOT_OWNER",
    );
    const s = base({ owners: { "feld-5": "p2", "feld-1": "p2" }, buildings: { "feld-1": 1 } });
    expect(code(s, "p1", propose("p2", side(0, ["feld-7"]), side(0, ["feld-1"])))).toBe(
      "NOT_OWNER",
    );
  });
  it("6: money above cash", () => {
    expect(code(base(), "p1", propose("p2", side(1501), side()))).toBe("NOT_ENOUGH_MONEY");
    expect(code(base(), "p1", propose("p2", side(), side(1501)))).toBe("NOT_ENOUGH_MONEY");
  });
  it("7: Freibriefe above the cards held", () => {
    expect(code(base(), "p1", propose("p2", side(0, [], 1), side()))).toBe("NO_JAIL_CARD");
    const s = base({ jailCards: { p1: ["a"] } });
    expect(code(s, "p1", propose("p2", side(0, [], 2), side()))).toBe("NO_JAIL_CARD");
    expect(code(s, "p1", propose("p2", side(), side(0, [], 1)))).toBe("NO_JAIL_CARD");
  });
  it("8: unaffordable interest on propose (Q43)", () => {
    const s = base({ mortgaged: ["feld-3"], money: { p1: 100 } });
    expect(code(s, "p1", propose("p2", side(100), side(0, ["feld-3"])))).toBe("NOT_ENOUGH_MONEY");
    expect(code(s, "p1", propose("p2", side(95), side(0, ["feld-3"])))).toBe("ok");
    const t = base({ mortgaged: ["feld-1"], money: { p2: 10 } });
    expect(code(t, "p1", propose("p2", side(0, ["feld-1"]), side(10)))).toBe("NOT_ENOUGH_MONEY");
  });
});

describe("what can be traded", () => {
  it("accepts gifts, uneven deals, money only and Freibrief only", () => {
    expect(code(base(), "p1", propose("p2", side(0, ["feld-1"]), side()))).toBe("ok");
    expect(code(base(), "p1", propose("p2", side(), side(0, ["feld-3", "feld-5"])))).toBe("ok");
    expect(code(base(), "p1", propose("p2", side(300), side()))).toBe("ok");
    expect(
      code(base({ jailCards: { p2: ["a", "b"] } }), "p1", propose("p2", side(), side(0, [], 2))),
    ).toBe("ok");
  });
  it("trades ferries and works on testhafen", () => {
    const s = makeState({
      boardId: "testhafen",
      owners: { "anleger-2": "p1", "werk-6": "p2", "feld-1": "p1" },
    });
    const open = ok(s, "p1", propose("p2", side(0, ["anleger-2"]), side(0, ["werk-6"]))).state;
    const r = ok(open, "p2", { type: "acceptTrade", tradeId: 1 });
    expect(r.state.trade).toBeNull();
    expect(r.state.owners).toMatchObject({ "anleger-2": "p2", "werk-6": "p1", "feld-1": "p1" });
  });
  it("tradeableSquares skips owned groups with buildings, keeps board order", () => {
    const board = getBoard("testbrett")!;
    const s = base({
      owners: { "feld-15": "p1", "feld-1": "p1", "feld-3": "p2", "feld-5": "p2" },
      buildings: { "feld-5": 1 },
    });
    expect(tradeableSquares(s, board)).toEqual(["feld-1", "feld-3", "feld-15"]);
  });
});

describe("open offer", () => {
  it("sets up the trade, the id and the phase", () => {
    const s = base({ turnPhase: "end", doublesInTurn: 1 });
    const r = ok(s, "p1", propose("p2", side(50, ["feld-1"]), side(0, ["feld-3"])));
    expect(r.state.turnPhase).toBe("trade");
    expect(r.state.tradeSeq).toBe(1);
    expect(r.state.trade).toEqual({
      id: 1,
      fromId: "p1",
      toId: "p2",
      offer: side(50, ["feld-1"]),
      request: side(0, ["feld-3"]),
      resumePhase: "end",
    });
    expect(r.events).toEqual([
      {
        type: "tradeProposed",
        tradeId: 1,
        playerId: "p1",
        partnerId: "p2",
        offer: side(50, ["feld-1"]),
        request: side(0, ["feld-3"]),
      },
    ]);
    expect(r.state.log.at(-1)?.event.type).toBe("tradeProposed");
    expect(r.state.doublesInTurn).toBe(1);
  });
  it("hands out rising ids", () => {
    const s = opened();
    const w = ok(s, "p1", { type: "withdrawTrade" }).state;
    expect(w.tradeSeq).toBe(1);
    expect(ok(w, "p1", propose("p2", side(5), side())).state.trade?.id).toBe(2);
  });
  it("makes the recipient the actor", () => {
    expect(actorOf(opened())).toBe("p2");
  });
  it("blocks the proposer and the recipient, and ignores third parties", () => {
    const s = opened();
    expect(code(s, "p1", { type: "rollDice" })).toBe("TRADE_PENDING");
    expect(code(s, "p1", propose("p2", side(5), side()))).toBe("TRADE_PENDING");
    expect(code(s, "p1", { type: "acceptTrade", tradeId: 1 })).toBe("TRADE_PENDING");
    expect(code(s, "p2", { type: "rollDice" })).toBe("TRADE_PENDING");
    expect(code(s, "p2", { type: "withdrawTrade" })).toBe("TRADE_PENDING");
    expect(code(s, "p2", { type: "mortgage", squareId: "feld-3" })).toBe("TRADE_PENDING");
    expect(code(s, "p3", { type: "acceptTrade", tradeId: 1 })).toBe("NOT_YOUR_TURN");
    expect(code(s, "p3", { type: "rollDice" })).toBe("NOT_YOUR_TURN");
  });
  it("rejects answers without an offer", () => {
    for (const a of [
      { type: "acceptTrade", tradeId: 1 },
      { type: "declineTrade", tradeId: 1 },
      { type: "withdrawTrade" },
    ] as const)
      expect(code(base(), "p1", a)).toBe("WRONG_PHASE");
    expect(code(base(), "p2", { type: "acceptTrade", tradeId: 1 })).toBe("NOT_YOUR_TURN");
  });
  it("in debt only the debtor proposes", () => {
    const debts = [
      { debtorId: "p2", creditors: [{ playerId: null, amount: 100 }], reason: "tax" as const },
    ];
    const s = base({ turnPhase: "debt", debts, resume: { type: "phase", phase: "end" } });
    expect(code(s, "p1", propose("p3", side(5), side()))).toBe("NOT_YOUR_TURN");
    expect(code(s, "p2", propose("p3", side(5), side()))).toBe("ok");
  });
});

describe("answering", () => {
  it("rejects a stale id on accept and decline", () => {
    const s = opened();
    expect(code(s, "p2", { type: "acceptTrade", tradeId: 2 })).toBe("STALE_TRADE");
    expect(code(s, "p2", { type: "declineTrade", tradeId: 0 })).toBe("STALE_TRADE");
  });
  it("accept swaps squares and money and restores the phase", () => {
    const s = opened({ turnPhase: "end", doublesInTurn: 2 });
    const r = ok(s, "p2", { type: "acceptTrade", tradeId: 1 });
    expect(r.state.owners).toMatchObject({ "feld-1": "p2", "feld-3": "p1", "feld-5": "p2" });
    expect(r.state.money).toMatchObject({ p1: 1450, p2: 1550, p3: 1500 });
    expect(r.state.trade).toBeNull();
    expect(r.state.turnPhase).toBe("end");
    expect(r.state.doublesInTurn).toBe(2);
    expect(r.state.activePlayerId).toBe("p1");
    expect(r.events).toEqual([
      {
        type: "tradeAccepted",
        tradeId: 1,
        playerId: "p2",
        partnerId: "p1",
        offer: side(50, ["feld-1"]),
        request: side(0, ["feld-3"]),
      },
    ]);
    expect(actorOf(r.state)).toBe("p1");
  });
  it("accept moves Freibriefe by count, first cards first", () => {
    const s = opened(
      { jailCards: { p1: ["a", "b", "c"], p2: ["x"] } },
      side(0, [], 2),
      side(0, [], 1),
    );
    const r = ok(s, "p2", { type: "acceptTrade", tradeId: 1 });
    expect(r.state.jailCards).toEqual({ p1: ["c", "x"], p2: ["a", "b"] });
    const emptied = opened({ jailCards: { p1: ["a"] } }, side(0, [], 1), side(10));
    expect(ok(emptied, "p2", { type: "acceptTrade", tradeId: 1 }).state.jailCards).toEqual({
      p2: ["a"],
    });
  });
  it("decline and withdraw close the offer and restore the phase", () => {
    const s = opened({ turnPhase: "end" });
    const d = ok(s, "p2", { type: "declineTrade", tradeId: 1 });
    expect(d.state.trade).toBeNull();
    expect(d.state.turnPhase).toBe("end");
    expect(d.state.owners).toEqual(owners);
    expect(d.events).toEqual([
      { type: "tradeDeclined", tradeId: 1, playerId: "p2", partnerId: "p1" },
    ]);
    const w = ok(s, "p1", { type: "withdrawTrade" });
    expect(w.state.trade).toBeNull();
    expect(w.state.turnPhase).toBe("end");
    expect(w.events).toEqual([
      { type: "tradeWithdrawn", tradeId: 1, playerId: "p1", partnerId: "p2" },
    ]);
  });
  it("logs events with rising seq", () => {
    const s = opened();
    const r = ok(s, "p2", { type: "declineTrade", tradeId: 1 });
    const seqs = r.state.log.map((e) => e.seq);
    expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
    expect(new Set(seqs).size).toBe(seqs.length);
    expect(r.state.log.map((e) => e.event.type)).toEqual(["tradeProposed", "tradeDeclined"]);
  });
});

describe("mortgaged squares", () => {
  const mortgaged = (extra: StateSpec = {}) =>
    opened({ mortgaged: ["feld-3"], interestDue: ["feld-3"], ...extra });
  it("the receiver pays the interest, the mortgage stays, the open mark goes", () => {
    const r = ok(mortgaged(), "p2", { type: "acceptTrade", tradeId: 1 });
    expect(r.state.mortgaged).toEqual(["feld-3"]);
    expect(r.state.interestDue).toEqual([]);
    expect(r.state.money).toMatchObject({ p1: 1450 - 5, p2: 1550 });
    expect(r.events.map((e) => e.type)).toEqual(["tradeAccepted", "mortgageInterestPaid"]);
    expect(r.events[1]).toEqual({
      type: "mortgageInterestPaid",
      playerId: "p1",
      square: 3,
      amount: 5,
    });
    const v = viewFor(r.state, "p1");
    expect(v.terms["feld-3"]!.redeem).toBe(50 + 5);
    expect(v.interestDue).toEqual([]);
  });
  it("charges both sides in board order", () => {
    const s = ok(
      base({ mortgaged: ["feld-1", "feld-3"], owners: { "feld-1": "p1", "feld-3": "p2" } }),
      "p1",
      propose("p2", side(0, ["feld-1"]), side(0, ["feld-3"])),
    ).state;
    const r = ok(s, "p2", { type: "acceptTrade", tradeId: 1 });
    expect(r.events.map((e) => e.type)).toEqual([
      "tradeAccepted",
      "mortgageInterestPaid",
      "mortgageInterestPaid",
    ]);
    expect(r.state.money).toMatchObject({ p1: 1495, p2: 1495 });
    expect(r.events.map((e) => (e as { square?: number }).square)).toEqual([undefined, 1, 3]);
  });
  it("tradeInterest computes both sides", () => {
    const s = mortgaged();
    expect(tradeInterest(s, getBoard("testbrett")!, s.trade!)).toEqual({ from: 5, to: 0 });
    expect(viewFor(s, "p3").trade?.interest).toEqual({ from: 5, to: 0 });
  });
  it("rounds the interest up (mortgage value 75 gives 8)", () => {
    const s = ok(
      makeState({
        boardId: "testhafen",
        owners: { "werk-6": "p2" },
        mortgaged: ["werk-6"],
      }),
      "p1",
      propose("p2", side(), side(0, ["werk-6"])),
    ).state;
    expect(viewFor(s, "p3").trade?.interest).toEqual({ from: 8, to: 0 });
    const r = ok(s, "p2", { type: "acceptTrade", tradeId: 1 });
    expect(r.events[1]).toEqual({
      type: "mortgageInterestPaid",
      playerId: "p1",
      square: 6,
      amount: 8,
    });
    expect(r.state.money).toMatchObject({ p1: 1492, p2: 1500 });
  });
  it("unaffordable interest on accept keeps the offer open", () => {
    const s = mortgaged();
    const poor = { ...s, money: { ...s.money, p1: 52 } };
    expect(code(poor, "p2", { type: "acceptTrade", tradeId: 1 })).toBe("NOT_ENOUGH_MONEY");
    expect(viewFor(poor, "p2").allowed.acceptTrade).toBe(false);
    expect(viewFor(poor, "p2").allowed.declineTrade).toBe(true);
    expect(code(poor, "p2", { type: "declineTrade", tradeId: 1 })).toBe("ok");
  });
});

describe("lapse on accept", () => {
  const trade = (extra: StateSpec = {}) =>
    makeState({
      turnPhase: "trade",
      doublesInTurn: 1,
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
  const lapses = (s: GameState) => {
    const r = ok(s, "p2", { type: "acceptTrade", tradeId: 1 });
    expect(r.events).toEqual([
      { type: "tradeLapsed", tradeId: 1, playerId: "p1", partnerId: "p2", reason: "invalid" },
    ]);
    expect(r.state.trade).toBeNull();
    expect(r.state.turnPhase).toBe("roll");
    expect(r.state.owners).toEqual(s.owners);
    expect(r.state.money).toEqual(s.money);
    expect(viewFor(s, "p2").allowed.acceptTrade).toBe(false);
  };
  it("proposer lost a square", () => lapses(trade({ owners: { "feld-3": "p2" } })));
  it("the group got a building", () =>
    lapses(
      trade({
        owners: { "feld-1": "p1", "feld-3": "p2" },
        buildings: { "feld-3": 1 },
      }),
    ));
  it("money too low", () =>
    lapses(trade({ owners: { "feld-1": "p1", "feld-3": "p2" }, money: { p1: 10 } })));
  it("Freibrief gone", () => {
    const s = trade({ owners: { "feld-1": "p1", "feld-3": "p2" } });
    s.trade!.offer = side(0, [], 1);
    lapses(s);
  });
});

describe("purity", () => {
  it("does not change a frozen input state", () => {
    const s = deepFreeze(opened({ mortgaged: ["feld-3"], jailCards: { p1: ["a"] } }));
    ok(s, "p2", { type: "acceptTrade", tradeId: 1 });
    ok(s, "p2", { type: "declineTrade", tradeId: 1 });
    ok(s, "p1", { type: "withdrawTrade" });
    expect(code(s, "p1", { type: "rollDice" })).toBe("TRADE_PENDING");
    const plain = deepFreeze(base());
    ok(plain, "p1", propose("p2", side(5, ["feld-1"]), side(0, ["feld-3"])));
  });
  it("does not alias the action's sides", () => {
    const offer = side(5, ["feld-1"]);
    const r = ok(base(), "p1", propose("p2", offer, side()));
    offer.squares.push("x");
    expect(r.state.trade!.offer.squares).toEqual(["feld-1"]);
  });
  it("viewFor never shows secret fields during a trade", () => {
    const json = JSON.stringify(viewFor(opened(), "p3"));
    expect(json).not.toContain("secret");
    expect(json).not.toContain("stateVersion");
  });
});
