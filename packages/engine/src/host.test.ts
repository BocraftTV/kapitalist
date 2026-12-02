import { describe, expect, it } from "vitest";
import { applyHostAction, createDiceRng } from "./index.js";
import type { HostAction } from "./index.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";

const rng = createDiceRng([]);
const host = (spec: StateSpec, a: HostAction) => applyHostAction(makeState(spec), a, rng);

describe("skipTurn", () => {
  it("rejects a stale turn", () => {
    expect(host({ turn: 3 }, { type: "skipTurn", turn: 2 })).toEqual({
      ok: false,
      code: "STALE_TURN",
    });
  });
  it("skips before and after the roll", () => {
    for (const turnPhase of ["roll", "end"] as const) {
      const r = host({ turnPhase }, { type: "skipTurn", turn: 1 });
      expect(r.ok && r.state.activePlayerId).toBe("p2");
      expect(r.ok && r.state.turnPhase).toBe("roll");
      expect(r.ok && r.events.map((e) => e.type)).toEqual(["turnSkipped", "turnStarted"]);
    }
  });
  it("rejects after game over", () => {
    expect(host({ winners: ["p1"] }, { type: "skipTurn", turn: 1 })).toEqual({
      ok: false,
      code: "GAME_OVER",
    });
  });
});

describe("host input immutability and unknown actions", () => {
  it("does not mutate the input for skipTurn and removePlayer", () => {
    for (const a of [
      { type: "skipTurn", turn: 1 },
      { type: "removePlayer", playerId: "p1" },
    ] as HostAction[]) {
      const s = makeState({ turnPhase: "end" });
      const copy = JSON.parse(JSON.stringify(s));
      applyHostAction(s, a, rng);
      expect(s).toEqual(copy);
    }
  });
  it("rejects unknown action types", () => {
    expect(host({}, { type: "bogus" } as unknown as HostAction)).toEqual({
      ok: false,
      code: "UNKNOWN_ACTION",
    });
  });
});

describe("removePlayer", () => {
  it("removes an inactive player", () => {
    const r = host({}, { type: "removePlayer", playerId: "p2" });
    expect(r.ok && r.state.removedPlayerIds).toEqual(["p2"]);
    expect(r.ok && r.state.activePlayerId).toBe("p1");
    expect(r.ok && r.state.turn).toBe(1);
  });
  it("removes the active player and moves on", () => {
    const r = host({ turnPhase: "end" }, { type: "removePlayer", playerId: "p1" });
    expect(r.ok && r.state.activePlayerId).toBe("p2");
    expect(r.ok && r.state.turnPhase).toBe("roll");
    expect(r.ok && r.state.turn).toBe(2);
  });
  it("ends the game below 2 players", () => {
    const r = host({ removed: ["p2"] }, { type: "removePlayer", playerId: "p3" });
    expect(r.ok && r.state.winnerIds).toEqual(["p1"]);
    expect(r.ok && r.events.map((e) => e.type)).toEqual(["playerRemoved", "gameEnded"]);
  });
  it("rejects unknown, removed and after game over", () => {
    expect(host({}, { type: "removePlayer", playerId: "zz" })).toEqual({
      ok: false,
      code: "UNKNOWN_PLAYER",
    });
    expect(host({ removed: ["p2"] }, { type: "removePlayer", playerId: "p2" })).toEqual({
      ok: false,
      code: "PLAYER_REMOVED",
    });
    expect(host({ winners: ["p1"] }, { type: "removePlayer", playerId: "p2" })).toEqual({
      ok: false,
      code: "GAME_OVER",
    });
  });
});
