import { describe, expect, it } from "vitest";
import { actorOf } from "./actor.js";
import { applyAction, getBoard, START_BONUS } from "./index.js";
import { createDiceRng } from "./test-rng.js";
import type { Action, GameState } from "./index.js";
import { makeState } from "./testkit.js";

const board = getBoard("testbrett")!;
const prop = (i: number) => {
  const sq = board.squares[i]!;
  if (sq.kind !== "property") throw new Error("not a property");
  return sq;
};
const roll = (s: GameState, p: string, faces: number[]) =>
  applyAction(s, p, { type: "rollDice" }, createDiceRng(faces));
const act = (s: GameState, p: string, a: Action) => applyAction(s, p, a, createDiceRng([]));
const end = (s: GameState, p: string) => act(s, p, { type: "endTurn" });
const ok = (r: ReturnType<typeof act>) => {
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};

describe("rollDice", () => {
  it("moves by the sum onto a free property and offers it", () => {
    const r = ok(roll(makeState(), "p1", [3, 4]));
    expect(r.state.positions.p1).toBe(7);
    expect(r.state.turnPhase).toBe("buy");
    expect(r.events).toEqual([
      { type: "diceRolled", playerId: "p1", dice: [3, 4], total: 7, from: 0, to: 7 },
      { type: "propertyOffered", playerId: "p1", square: 7, price: prop(7).price },
    ]);
  });
  it("ends the phase on a square without effect", () => {
    const r = ok(roll(makeState(), "p1", [3, 3]));
    expect(r.state.positions.p1).toBe(6);
    const r2 = ok(roll(makeState(), "p1", [1, 5]));
    expect(r2.state.turnPhase).toBe("end");
  });
  it("wraps around the board and pays the start bonus", () => {
    const r = ok(roll(makeState({ positions: { p1: 14 } }), "p1", [1, 2]));
    expect(r.state.positions.p1).toBe(1);
    expect(r.state.money.p1).toBe(1500 + START_BONUS);
    expect(r.events.map((e) => e.type)).toContain("passedStart");
  });
  it("pays the start bonus for landing exactly on start", () => {
    const r = ok(roll(makeState({ positions: { p1: 10 } }), "p1", [3, 3]));
    expect(r.state.positions.p1).toBe(0);
    expect(r.state.money.p1).toBe(1500 + START_BONUS);
  });
  it("pays no bonus when sent to jail by the go-to-jail square", () => {
    const r = ok(roll(makeState({ positions: { p1: 8 } }), "p1", [1, 3]));
    expect(r.state.positions.p1).toBe(4);
    expect(r.state.jail).toEqual({ p1: 0 });
    expect(r.state.money.p1).toBe(1500);
    expect(r.state.turnPhase).toBe("end");
    expect(r.events.map((e) => e.type)).toEqual(["diceRolled", "sentToJail"]);
  });
  it("increments seq across turns", () => {
    const a = ok(roll(makeState(), "p1", [1, 5]));
    expect(a.state.lastRoll?.seq).toBe(1);
    const b = ok(end(a.state, "p1"));
    expect(b.state.lastRoll?.seq).toBe(1);
    const c = ok(roll(b.state, "p2", [2, 3]));
    expect(c.state.lastRoll?.seq).toBe(2);
    expect(c.state.rollSeq).toBe(2);
  });
  it("rejects wrong player, second roll, unknown board", () => {
    expect(roll(makeState(), "p2", [1, 1])).toEqual({ ok: false, code: "NOT_YOUR_TURN" });
    const a = ok(roll(makeState(), "p1", [1, 5]));
    expect(roll(a.state, "p1", [1, 1])).toEqual({ ok: false, code: "WRONG_PHASE" });
    expect(roll({ ...makeState(), boardId: "nope" }, "p1", [1, 1])).toEqual({
      ok: false,
      code: "UNKNOWN_BOARD",
    });
  });
});

describe("doubles", () => {
  it("grants an extra roll after a double", () => {
    const r = ok(roll(makeState(), "p1", [3, 3]));
    expect(r.state.doublesInTurn).toBe(1);
    expect(r.state.turnPhase).toBe("roll");
    expect(r.state.activePlayerId).toBe("p1");
  });
  it("keeps the extra roll after buy and decline", () => {
    const o = ok(roll(makeState({ positions: { p1: 3 } }), "p1", [1, 1]));
    expect(o.state.positions.p1).toBe(5);
    expect(o.state.turnPhase).toBe("buy");
    expect(ok(act(o.state, "p1", { type: "buyProperty" })).state.turnPhase).toBe("roll");
    const declined = ok(act(o.state, "p1", { type: "declineProperty" }));
    expect(declined.state.turnPhase).toBe("auction");
    expect(declined.state.resume).toEqual({ type: "phase", phase: "roll" });
  });
  it("a double onto the go-to-jail square jails without an extra roll", () => {
    const r = ok(roll(makeState({ positions: { p1: 10 } }), "p1", [1, 1]));
    expect(r.state.jail).toEqual({ p1: 0 });
    expect(r.state.positions.p1).toBe(4);
    expect(r.state.turnPhase).toBe("end");
    expect(r.state.doublesInTurn).toBe(0);
  });
  it("resets the counter on a non-double", () => {
    const r = ok(roll(makeState({ doublesInTurn: 1 }), "p1", [1, 5]));
    expect(r.state.doublesInTurn).toBe(0);
    expect(r.state.turnPhase).toBe("end");
  });
  it("sends to jail on the third double without moving", () => {
    const r = ok(roll(makeState({ doublesInTurn: 2, positions: { p1: 2 } }), "p1", [2, 2]));
    expect(r.state.positions.p1).toBe(4);
    expect(r.state.jail).toEqual({ p1: 0 });
    expect(r.state.turnPhase).toBe("end");
    expect(r.state.doublesInTurn).toBe(0);
    expect(r.state.lastRoll).toMatchObject({ from: 2, to: 2 });
    expect(r.events).toEqual([
      { type: "diceRolled", playerId: "p1", dice: [2, 2], total: 4, from: 2, to: 2 },
      { type: "sentToJail", playerId: "p1", reason: "doubles" },
    ]);
  });
  it("resets the counter for the next player", () => {
    const r = ok(end(makeState({ turnPhase: "end", doublesInTurn: 1 }), "p1"));
    expect(r.state.doublesInTurn).toBe(0);
  });
});

describe("buying", () => {
  const offer = () => makeState({ turnPhase: "buy", positions: { p1: 7 } });
  it("buy deducts the price and sets the owner", () => {
    const r = ok(act(offer(), "p1", { type: "buyProperty" }));
    expect(r.state.money.p1).toBe(1500 - prop(7).price);
    expect(r.state.owners).toEqual({ "feld-7": "p1" });
    expect(r.state.turnPhase).toBe("end");
    expect(r.events).toEqual([
      { type: "propertyBought", playerId: "p1", square: 7, price: prop(7).price },
    ]);
  });
  it("decline starts an auction that begins after the active player", () => {
    const r = ok(act(offer(), "p1", { type: "declineProperty" }));
    expect(r.state.owners).toEqual({});
    expect(r.state.money.p1).toBe(1500);
    expect(r.state.turnPhase).toBe("auction");
    expect(r.state.auction).toMatchObject({ square: 7, highBid: 0, bidderId: "p2" });
    expect(r.state.turn).toBe(offer().turn);
    expect(r.events).toEqual([
      { type: "propertyDeclined", playerId: "p1", square: 7 },
      { type: "auctionStarted", square: 7, reason: "declined" },
    ]);
  });
  it("rejects a buy without enough money but allows decline", () => {
    const s = makeState({ turnPhase: "buy", positions: { p1: 7 }, money: { p1: 10 } });
    expect(act(s, "p1", { type: "buyProperty" })).toEqual({ ok: false, code: "NOT_ENOUGH_MONEY" });
    expect(ok(act(s, "p1", { type: "declineProperty" })).state.turnPhase).toBe("auction");
  });
  it("offers even when the player cannot afford it", () => {
    const r = ok(roll(makeState({ money: { p1: 1 } }), "p1", [3, 4]));
    expect(r.state.turnPhase).toBe("buy");
  });
  it("rejects buy and decline outside the buy phase", () => {
    for (const turnPhase of ["roll", "end"] as const)
      for (const type of ["buyProperty", "declineProperty"] as const)
        expect(act(makeState({ turnPhase }), "p1", { type })).toEqual({
          ok: false,
          code: "WRONG_PHASE",
        });
  });
  it("rejects other players", () => {
    expect(act(offer(), "p2", { type: "buyProperty" })).toEqual({
      ok: false,
      code: "NOT_YOUR_TURN",
    });
  });
});

describe("endTurn", () => {
  it("rejects before the roll and during an offer", () => {
    expect(end(makeState(), "p1")).toEqual({ ok: false, code: "WRONG_PHASE" });
    expect(end(makeState({ turnPhase: "buy" }), "p1")).toEqual({ ok: false, code: "WRONG_PHASE" });
  });
  it("passes to the next player", () => {
    const r = ok(end(makeState({ turnPhase: "end" }), "p1"));
    expect(r.state.activePlayerId).toBe("p2");
    expect(r.state.turn).toBe(2);
    expect(r.state.turnPhase).toBe("roll");
    expect(r.events.map((e) => e.type)).toEqual(["turnEnded", "turnStarted"]);
  });
  it("skips removed players and wraps", () => {
    const r = ok(end(makeState({ turnPhase: "end", removed: ["p2"] }), "p1"));
    expect(r.state.activePlayerId).toBe("p3");
    const w = ok(end(makeState({ turnPhase: "end", active: "p3", removed: ["p1"] }), "p3"));
    expect(w.state.activePlayerId).toBe("p2");
  });
  it("skips bankrupt players", () => {
    const r = ok(end(makeState({ turnPhase: "end", bankrupt: ["p2"] }), "p1"));
    expect(r.state.activePlayerId).toBe("p3");
  });
});

describe("input immutability", () => {
  it("never mutates the input state", () => {
    const cases: [GameState, Action, number[]][] = [
      [makeState({ turnPhase: "end" }), { type: "endTurn" }, []],
      [makeState(), { type: "rollDice" }, [3, 4]],
      [makeState({ turnPhase: "buy", positions: { p1: 7 } }), { type: "buyProperty" }, []],
      [makeState({ turnPhase: "buy", positions: { p1: 7 } }), { type: "declineProperty" }, []],
      [makeState({ jail: { p1: 0 }, positions: { p1: 4 } }), { type: "payJailFee" }, []],
      [
        makeState({ jail: { p1: 2 }, positions: { p1: 4 }, money: { p1: 10 } }),
        { type: "rollDice" },
        [1, 2],
      ],
    ];
    for (const [s, a, faces] of cases) {
      const copy = JSON.parse(JSON.stringify(s));
      applyAction(s, "p1", a, createDiceRng(faces));
      expect(s).toEqual(copy);
    }
  });
});

describe("applyAction misc", () => {
  it("GAME_OVER wins over NOT_YOUR_TURN", () => {
    expect(roll(makeState({ winners: ["p1"] }), "p2", [1, 1])).toEqual({
      ok: false,
      code: "GAME_OVER",
    });
  });
  it("rejects unknown types", () => {
    const r = applyAction(
      makeState(),
      "p1",
      { type: "bogus" } as unknown as Action,
      createDiceRng([]),
    );
    expect(r).toEqual({ ok: false, code: "UNKNOWN_ACTION" });
  });
});

describe("auction actor", () => {
  it("only the bidder acts in phase auction", () => {
    const s = makeState({
      turnPhase: "auction",
      auction: { square: 1, highBid: 0, highBidderId: null, bidderId: "p2", passedIds: [] },
    });
    expect(actorOf(s)).toBe("p2");
    const r = applyAction(s, "p1", { type: "passAuction" }, createDiceRng([]));
    expect(r).toEqual({ ok: false, code: "NOT_YOUR_TURN" });
  });
});
