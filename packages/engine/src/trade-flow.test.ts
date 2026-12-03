import { describe, expect, it } from "vitest";
import { applyAction, applyHostAction, getBoard, viewFor } from "./index.js";
import type { Action, Debt, GameEvent, GameState, HostAction, TradeSide } from "./index.js";
import { bankruptCurrentDebtor } from "./flow.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";

const rng = createDiceRng([]);
const side = (money = 0, squares: string[] = [], jailCards = 0): TradeSide => ({
  money,
  squares,
  jailCards,
});
const ok = (s: GameState, id: string, a: Action) => {
  const r = applyAction(s, id, a, rng);
  if (!r.ok) throw new Error(r.code);
  return r;
};
const host = (s: GameState, a: HostAction) => {
  const r = applyHostAction(s, a, rng);
  if (!r.ok) throw new Error(r.code);
  return r;
};
const propose = (partnerId: string, offer: TradeSide, request: TradeSide): Action => ({
  type: "proposeTrade",
  partnerId,
  offer,
  request,
});
const owners = { "feld-1": "p1", "feld-3": "p2", "feld-5": "p2" };
const debtOf = (debtorId: string, amount = 200, to: string | null = null): Debt[] => [
  { debtorId, creditors: [{ playerId: to, amount }], reason: "tax" },
];
const base = (extra: StateSpec = {}) => makeState({ owners, ...extra });

describe("trade in the debt phase", () => {
  it("a non-active debtor trades, the phase returns to debt and the debt is paid", () => {
    const s = base({
      turnPhase: "debt",
      money: { p2: 100 },
      debts: debtOf("p2"),
      resume: { type: "phase", phase: "end" },
    });
    const open = ok(s, "p2", propose("p1", side(0, ["feld-3"]), side(150))).state;
    expect(open.turnPhase).toBe("trade");
    expect(open.trade?.resumePhase).toBe("debt");
    expect(open.debts).toEqual(s.debts);
    expect(viewFor(open, "p1").allowed.acceptTrade).toBe(true);
    const done = ok(open, "p1", { type: "acceptTrade", tradeId: 1 }).state;
    expect(done.turnPhase).toBe("debt");
    expect(done.debts).toEqual(s.debts);
    expect(done.resume).toEqual(s.resume);
    expect(done.money.p2).toBe(250);
    expect(done.activePlayerId).toBe("p1");
    const paid = ok(done, "p2", { type: "payDebt" }).state;
    expect(paid.money.p2).toBe(50);
    expect(paid.turnPhase).toBe("end");
    expect(paid.activePlayerId).toBe("p1");
  });
  it("leaves a non-empty auctionQueue unchanged on accept and decline", () => {
    const s = base({
      turnPhase: "debt",
      money: { p2: 100 },
      debts: debtOf("p2"),
      resume: { type: "phase", phase: "end" },
      auctionQueue: [7, 9],
    });
    const open = ok(s, "p2", propose("p1", side(0, ["feld-3"]), side(150))).state;
    expect(open.auctionQueue).toEqual([7, 9]);
    expect(ok(open, "p1", { type: "acceptTrade", tradeId: 1 }).state.auctionQueue).toEqual([7, 9]);
    expect(ok(open, "p1", { type: "declineTrade", tradeId: 1 }).state.auctionQueue).toEqual([7, 9]);
  });
  it("an active debtor trades and can pay afterwards", () => {
    const s = base({
      turnPhase: "debt",
      money: { p1: 100 },
      debts: debtOf("p1"),
      resume: { type: "phase", phase: "roll" },
      doublesInTurn: 1,
    });
    const open = ok(s, "p1", propose("p3", side(0, ["feld-1"]), side(150))).state;
    expect(open.trade?.toId).toBe("p3");
    const done = ok(open, "p3", { type: "acceptTrade", tradeId: 1 }).state;
    expect(done.turnPhase).toBe("debt");
    expect(ok(done, "p1", { type: "payDebt" }).state.turnPhase).toBe("roll");
  });
  it("a declined debt-phase offer returns to debt; bankruptcy is still possible", () => {
    const s = base({ turnPhase: "debt", debts: debtOf("p2", 100, "p1") });
    const open = ok(s, "p2", propose("p1", side(10), side())).state;
    const back = ok(open, "p1", { type: "declineTrade", tradeId: 1 }).state;
    expect(back.turnPhase).toBe("debt");
    expect(viewFor(back, "p2").allowed.declareBankruptcy).toBe(true);
  });
});

describe("trade keeps the turn", () => {
  it("returns to roll after a double with doublesInTurn unchanged", () => {
    const s = base({ doublesInTurn: 1, turnPhase: "roll" });
    const open = ok(s, "p1", propose("p2", side(5), side())).state;
    for (const answer of [
      () => ok(open, "p2", { type: "declineTrade", tradeId: 1 }).state,
      () => ok(open, "p1", { type: "withdrawTrade" }).state,
      () => ok(open, "p2", { type: "acceptTrade", tradeId: 1 }).state,
    ]) {
      const r = answer();
      expect(r.turnPhase).toBe("roll");
      expect(r.doublesInTurn).toBe(1);
      expect(r.turn).toBe(1);
      expect(r.activePlayerId).toBe("p1");
      expect(r.auctionQueue).toEqual([]);
    }
  });
});

describe("host actions with an open offer", () => {
  const open = (extra: StateSpec = {}) =>
    ok(base(extra), "p1", propose("p2", side(5), side(0, ["feld-3"]))).state;
  it("skipTurn only ends the offer (Q42)", () => {
    const s = open({ turnPhase: "end" });
    const r = host(s, { type: "skipTurn", turn: 1 });
    expect(r.state.trade).toBeNull();
    expect(r.state.turnPhase).toBe("end");
    expect(r.state.turn).toBe(1);
    expect(r.state.activePlayerId).toBe("p1");
    expect(r.events).toEqual([
      { type: "tradeLapsed", tradeId: 1, playerId: "p1", partnerId: "p2", reason: "skipped" },
    ]);
    const second = host(r.state, { type: "skipTurn", turn: 1 });
    expect(second.state.turn).toBe(2);
    expect(second.events.map((e) => e.type)).toEqual(["turnSkipped", "turnStarted"]);
  });
  it("skipTurn with a stale turn is still rejected", () => {
    expect(applyHostAction(open(), { type: "skipTurn", turn: 9 }, rng)).toEqual({
      ok: false,
      code: "STALE_TURN",
    });
  });
  it("removing the proposer lapses the offer, then the turn passes on", () => {
    const r = host(open(), { type: "removePlayer", playerId: "p1" });
    expect(r.events.map((e) => e.type)).toEqual(["tradeLapsed", "playerRemoved", "turnStarted"]);
    expect(r.events[0]).toMatchObject({ reason: "removed" });
    expect(r.state.trade).toBeNull();
    expect(r.state.activePlayerId).toBe("p2");
    expect(r.state.turnPhase).toBe("roll");
  });
  it("removing the recipient lapses the offer and the proposer goes on", () => {
    const r = host(open({ turnPhase: "end" }), { type: "removePlayer", playerId: "p2" });
    expect(r.events[0]).toMatchObject({ type: "tradeLapsed", reason: "removed" });
    expect(r.state.trade).toBeNull();
    expect(r.state.turnPhase).toBe("end");
    expect(r.state.activePlayerId).toBe("p1");
    expect(r.state.owners).toEqual({ "feld-1": "p1" });
  });
  it("removing an uninvolved active player in a debt-phase trade keeps offer and phase", () => {
    const s = ok(
      base({
        turnPhase: "debt",
        money: { p2: 100 },
        debts: debtOf("p2"),
        resume: { type: "phase", phase: "end" },
      }),
      "p2",
      propose("p3", side(0, ["feld-3"]), side(150)),
    ).state;
    expect(s.activePlayerId).toBe("p1");
    const r = host(s, { type: "removePlayer", playerId: "p1" });
    expect(r.events.map((e) => e.type)).toEqual(["playerRemoved", "turnStarted"]);
    expect(r.state.trade).not.toBeNull();
    expect(r.state.turnPhase).toBe("trade");
    expect(r.state.resume).toEqual({ type: "phase", phase: "roll" });
    expect(r.state.activePlayerId).toBe("p2");
    expect(r.state.debts).toEqual(s.debts);
    // After the offer closes the debt comes first, then the next player's turn.
    const accepted = ok(r.state, "p3", { type: "acceptTrade", tradeId: 1 }).state;
    expect(accepted.turnPhase).toBe("debt");
    const paid = ok(accepted, "p2", { type: "payDebt" }).state;
    expect(paid.turnPhase).toBe("roll");
    expect(paid.turn).toBe(2);
    expect(paid.activePlayerId).toBe("p2");
  });
  it("removing an uninvolved inactive player keeps the offer open", () => {
    const r = host(open({ turnPhase: "end" }), { type: "removePlayer", playerId: "p3" });
    expect(r.state.trade?.id).toBe(1);
    expect(r.state.turnPhase).toBe("trade");
    expect(r.state.trade?.resumePhase).toBe("end");
  });
  it("removal that ends the game leaves no offer", () => {
    const s = base({ players: ["p1", "p2"] });
    const t = ok(s, "p1", propose("p2", side(5), side())).state;
    const r = host(t, { type: "removePlayer", playerId: "p2" });
    expect(r.state.winnerIds).toEqual(["p1"]);
    expect(r.state.trade).toBeNull();
    expect(viewFor(r.state, "p1").trade).toBeNull();
  });
});

describe("bankruptcy", () => {
  const board = getBoard("testbrett")!;
  it("an offer involving the bankrupt player lapses (safeguard)", () => {
    const s: GameState = {
      ...base({ turnPhase: "trade", debts: debtOf("p2", 100, "p1") }),
      trade: {
        id: 1,
        fromId: "p2",
        toId: "p3",
        offer: side(5),
        request: side(),
        resumePhase: "debt",
      },
      tradeSeq: 1,
    };
    const events: GameEvent[] = [];
    const r = bankruptCurrentDebtor(s, board, events);
    expect(r.trade).toBeNull();
    expect(r.bankruptPlayerIds).toEqual(["p2"]);
    expect(events[0]).toMatchObject({ type: "tradeLapsed", reason: "bankrupt", playerId: "p2" });
    expect(events.map((e) => e.type)).toContain("bankrupt");
  });
  it("an uninvolved bankruptcy keeps the offer", () => {
    const s: GameState = {
      ...base({ turnPhase: "trade", debts: debtOf("p3", 100, "p1") }),
      trade: {
        id: 1,
        fromId: "p1",
        toId: "p2",
        offer: side(5),
        request: side(),
        resumePhase: "roll",
      },
      tradeSeq: 1,
    };
    const r = bankruptCurrentDebtor(s, board, []);
    expect(r.trade?.id).toBe(1);
  });
  it("a game end clears the offer", () => {
    const s: GameState = {
      ...base({ players: ["p1", "p2"], turnPhase: "trade", debts: debtOf("p2", 100, "p1") }),
      trade: {
        id: 1,
        fromId: "p1",
        toId: "p2",
        offer: side(5),
        request: side(),
        resumePhase: "debt",
      },
      tradeSeq: 1,
    };
    const r = bankruptCurrentDebtor(s, board, []);
    expect(r.winnerIds).toEqual(["p1"]);
    expect(r.trade).toBeNull();
  });
});
