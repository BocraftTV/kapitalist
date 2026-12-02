import { describe, expect, it } from "vitest";
import { applyAction, createDiceRng } from "./index.js";
import type { Action, GameState } from "./index.js";
import { makeState } from "./testkit.js";

const roll = (s: GameState, p: string, faces: number[]) =>
  applyAction(s, p, { type: "rollDice" }, createDiceRng(faces));
const end = (s: GameState, p: string) => applyAction(s, p, { type: "endTurn" }, createDiceRng([]));

describe("rollDice", () => {
  it("moves by the sum", () => {
    const r = roll(makeState(), "p1", [3, 4]);
    expect(r.ok && r.state.positions.p1).toBe(7);
    expect(r.ok && r.state.turnPhase).toBe("end");
    expect(r.ok && r.events).toEqual([
      { type: "diceRolled", playerId: "p1", dice: [3, 4], total: 7, from: 0, to: 7 },
    ]);
  });
  it("wraps around the board", () => {
    const r = roll(makeState({ positions: { p1: 14 } }), "p1", [1, 2]);
    expect(r.ok && r.state.positions.p1).toBe(1);
  });
  it("increments seq across turns", () => {
    const a = roll(makeState(), "p1", [1, 1]);
    if (!a.ok) throw new Error("rejected");
    expect(a.state.lastRoll?.seq).toBe(1);
    const b = end(a.state, "p1");
    if (!b.ok) throw new Error("rejected");
    expect(b.state.lastRoll?.seq).toBe(1);
    const c = roll(b.state, "p2", [2, 2]);
    expect(c.ok && c.state.lastRoll?.seq).toBe(2);
    expect(c.ok && c.state.rollSeq).toBe(2);
  });
  it("rejects wrong player, second roll, unknown board", () => {
    expect(roll(makeState(), "p2", [1, 1])).toEqual({ ok: false, code: "NOT_YOUR_TURN" });
    const a = roll(makeState(), "p1", [1, 1]);
    if (!a.ok) throw new Error("rejected");
    expect(roll(a.state, "p1", [1, 1])).toEqual({ ok: false, code: "WRONG_PHASE" });
    expect(roll({ ...makeState(), boardId: "nope" }, "p1", [1, 1])).toEqual({
      ok: false,
      code: "UNKNOWN_BOARD",
    });
  });
});

describe("endTurn", () => {
  it("rejects before the roll", () => {
    expect(end(makeState(), "p1")).toEqual({ ok: false, code: "WRONG_PHASE" });
  });
  it("passes to the next player", () => {
    const r = end(makeState({ turnPhase: "end" }), "p1");
    expect(r.ok && r.state.activePlayerId).toBe("p2");
    expect(r.ok && r.state.turn).toBe(2);
    expect(r.ok && r.state.turnPhase).toBe("roll");
    expect(r.ok && r.events.map((e) => e.type)).toEqual(["turnEnded", "turnStarted"]);
  });
  it("skips removed players and wraps", () => {
    const r = end(makeState({ turnPhase: "end", removed: ["p2"] }), "p1");
    expect(r.ok && r.state.activePlayerId).toBe("p3");
    const w = end(makeState({ turnPhase: "end", active: "p3", removed: ["p1"] }), "p3");
    expect(w.ok && w.state.activePlayerId).toBe("p2");
  });
});

describe("input immutability", () => {
  it("endTurn leaves the input state unchanged", () => {
    const s = makeState({ turnPhase: "end" });
    const copy = JSON.parse(JSON.stringify(s));
    end(s, "p1");
    expect(s).toEqual(copy);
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
  it("does not mutate the input", () => {
    const s = makeState();
    const copy = JSON.parse(JSON.stringify(s));
    roll(s, "p1", [3, 4]);
    expect(s).toEqual(copy);
  });
});
