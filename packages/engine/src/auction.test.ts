import { describe, expect, it } from "vitest";
import { actorOf } from "./actor.js";
import { auctionOptions } from "./auction.js";
import { applyAction, applyHostAction } from "./index.js";
import type { Action, GameState } from "./index.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";

const rng = createDiceRng([]);
const act = (s: GameState, p: string, a: Action) => applyAction(s, p, a, rng);
const ok = (r: ReturnType<typeof act>) => {
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};
const offer = (extra: Parameters<typeof makeState>[0] = {}) =>
  makeState({ turnPhase: "buy", positions: { p1: 7 }, ...extra });
const decline = (s: GameState) => ok(act(s, "p1", { type: "declineProperty" })).state;
const bid = (s: GameState, p: string, amount: number) =>
  ok(act(s, p, { type: "bid", amount })).state;
const pass = (s: GameState, p: string) => ok(act(s, p, { type: "passAuction" })).state;

describe("auction after a decline", () => {
  it("only the bidder acts; order follows the seats after the active player", () => {
    const s = decline(offer());
    expect(actorOf(s)).toBe("p2");
    expect(act(s, "p1", { type: "bid", amount: 10 })).toEqual({ ok: false, code: "NOT_YOUR_TURN" });
    const s2 = bid(s, "p2", 10);
    expect(s2.auction).toMatchObject({ highBid: 10, highBidderId: "p2", bidderId: "p3" });
    expect(bid(s2, "p3", 20).auction?.bidderId).toBe("p1");
  });
  it("enforces minimum, raise and cash limit", () => {
    const s = decline(offer({ money: { p2: 100 } }));
    expect(act(s, "p2", { type: "bid", amount: 5 })).toEqual({ ok: false, code: "BID_TOO_LOW" });
    expect(act(s, "p2", { type: "bid", amount: 110 })).toEqual({
      ok: false,
      code: "NOT_ENOUGH_MONEY",
    });
    const s2 = bid(s, "p2", 100);
    expect(act(s2, "p3", { type: "bid", amount: 100 })).toEqual({ ok: false, code: "BID_TOO_LOW" });
    expect(auctionOptions(s2, "p3")).toEqual({ bid: true, passAuction: true, minBid: 110 });
  });
  it("a bidder who cannot pay the next minimum passes automatically", () => {
    const s = decline(offer({ money: { p3: 50 } }));
    const s2 = bid(s, "p2", 50);
    expect(s2.auction?.passedIds).toEqual(["p3"]);
    expect(s2.auction?.bidderId).toBe("p1");
  });
  it("the last bidder wins and pays; the turn resumes", () => {
    let s = decline(offer());
    s = bid(s, "p2", 30);
    s = pass(s, "p3");
    const r = ok(act(s, "p1", { type: "passAuction" }));
    expect(r.state.owners["feld-7"]).toBe("p2");
    expect(r.state.money.p2).toBe(1470);
    expect(r.state.turnPhase).toBe("end");
    expect(r.state.auction).toBeNull();
    expect(r.state.turn).toBe(offer().turn);
    expect(r.events.map((e) => e.type)).toEqual(["auctionPassed", "auctionWon"]);
  });
  it("resumes with a roll after a double", () => {
    let s = decline(offer({ doublesInTurn: 1 }));
    for (const p of ["p2", "p3", "p1"]) s = pass(s, p);
    expect(s.turnPhase).toBe("roll");
    expect(s.owners).toEqual({});
  });
  it("everyone passing leaves the square free", () => {
    let s = decline(offer());
    s = pass(s, "p2");
    s = pass(s, "p3");
    const r = ok(act(s, "p1", { type: "passAuction" }));
    expect(r.state.owners).toEqual({});
    expect(r.state.turnPhase).toBe("end");
    expect(r.events.map((e) => e.type)).toEqual(["auctionPassed", "auctionEnded"]);
  });
  it("the last player without a bid gets his turn", () => {
    let s = decline(offer());
    s = pass(s, "p2");
    s = pass(s, "p3");
    expect(s.auction?.bidderId).toBe("p1");
    expect(s.turnPhase).toBe("auction");
  });
  it("everyone broke ends the auction at once", () => {
    const s = decline(offer({ money: { p1: 5, p2: 5, p3: 5 } }));
    expect(s.turnPhase).toBe("end");
    expect(s.auction).toBeNull();
  });
});

describe("host actions in an auction", () => {
  it("skipTurn makes the current bidder pass", () => {
    const s = decline(offer());
    const r = applyHostAction(s, { type: "skipTurn", turn: s.turn }, rng);
    if (!r.ok) throw new Error(r.code);
    expect(r.state.auction?.passedIds).toEqual(["p2"]);
    expect(r.state.auction?.bidderId).toBe("p3");
  });
  it("removing the high bidder cancels the auction", () => {
    const s = bid(decline(offer()), "p2", 10);
    const r = applyHostAction(s, { type: "removePlayer", playerId: "p2" }, rng);
    if (!r.ok) throw new Error(r.code);
    expect(r.state.auction).toBeNull();
    expect(r.state.owners).toEqual({});
    expect(r.state.turnPhase).toBe("end");
    expect(r.events.map((e) => e.type)).toContain("auctionEnded");
  });
  it("removing another bidder counts as a pass", () => {
    const s = decline(offer());
    const r = applyHostAction(s, { type: "removePlayer", playerId: "p2" }, rng);
    if (!r.ok) throw new Error(r.code);
    expect(r.state.auction?.bidderId).toBe("p3");
  });
  it("removing the active player keeps the auction, then the next player rolls", () => {
    let s = decline(offer());
    const r = applyHostAction(s, { type: "removePlayer", playerId: "p1" }, rng);
    if (!r.ok) throw new Error(r.code);
    s = r.state;
    expect(s.turnPhase).toBe("auction");
    expect(s.activePlayerId).toBe("p2");
    s = pass(pass(s, "p2"), "p3");
    expect(s.turnPhase).toBe("roll");
    expect(s.activePlayerId).toBe("p2");
  });
});

describe("bankruptcy auctions", () => {
  it("auction every freed square in board order, then the next player rolls", () => {
    const s = makeState({
      turnPhase: "debt",
      money: { p1: 0 },
      owners: { "feld-7": "p1", "feld-1": "p1" },
      debts: [{ debtorId: "p1", creditors: [{ playerId: null, amount: 100000 }], reason: "card" }],
    });
    const r = applyHostAction(s, { type: "skipTurn", turn: s.turn }, rng);
    if (!r.ok) throw new Error(r.code);
    let t = r.state;
    expect(t.bankruptPlayerIds).toEqual(["p1"]);
    expect(t.owners).toEqual({});
    expect(t.activePlayerId).toBe("p2");
    expect(t.turnPhase).toBe("auction");
    expect(t.auction?.square).toBe(1);
    expect(t.auctionQueue).toEqual([7]);
    expect(t.auction?.bidderId).toBe("p3");
    t = bid(t, "p3", 10);
    t = pass(t, "p2");
    expect(t.owners["feld-1"]).toBe("p3");
    expect(t.auction?.square).toBe(7);
    t = pass(pass(t, "p3"), "p2");
    expect(t.turnPhase).toBe("roll");
    expect(t.activePlayerId).toBe("p2");
    expect(t.owners["feld-7"]).toBeUndefined();
  });
});
