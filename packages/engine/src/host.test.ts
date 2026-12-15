import { describe, expect, it } from "vitest";
import { applyHostAction } from "./index.js";
import { createDiceRng } from "./test-rng.js";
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
  it("skips in the end phase and keeps jail attempts", () => {
    const r = host({ turnPhase: "end", jail: { p1: 1 } }, { type: "skipTurn", turn: 1 });
    expect(r.ok && r.state.jail).toEqual({ p1: 1 });
    expect(r.ok && r.state.activePlayerId).toBe("p2");
  });
  it("keeps jail attempts when skipping before the roll", () => {
    const r = host({ turnPhase: "roll", jail: { p1: 2 } }, { type: "skipTurn", turn: 1 });
    expect(r.ok && r.state.jail).toEqual({ p1: 2 });
    expect(r.ok && r.state.activePlayerId).toBe("p2");
  });
  it("lapses an open offer and keeps the square free", () => {
    const r = host({ turnPhase: "buy", positions: { p1: 7 } }, { type: "skipTurn", turn: 1 });
    expect(r.ok && r.events.map((e) => e.type)).toEqual([
      "offerLapsed",
      "turnSkipped",
      "turnStarted",
    ]);
    expect(r.ok && r.events[0]).toEqual({ type: "offerLapsed", playerId: "p1", square: 7 });
    expect(r.ok && r.state.owners).toEqual({});
    expect(r.ok && r.state.turnPhase).toBe("roll");
  });
  it("skips bankrupt players", () => {
    const r = host({ bankrupt: ["p2"] }, { type: "skipTurn", turn: 1 });
    expect(r.ok && r.state.activePlayerId).toBe("p3");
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
  it("lapses the active player's buy offer before removing him", () => {
    const r = host(
      { turnPhase: "buy", positions: { p1: 7 } },
      { type: "removePlayer", playerId: "p1" },
    );
    expect(r.ok && r.events.map((e) => e.type)).toEqual([
      "offerLapsed",
      "playerRemoved",
      "turnStarted",
    ]);
    expect(r.ok && r.events[0]).toEqual({ type: "offerLapsed", playerId: "p1", square: 7 });
  });
  it("frees properties and zeroes money", () => {
    const r = host(
      { owners: { "feld-1": "p2", "feld-5": "p3" }, jail: { p2: 1 } },
      { type: "removePlayer", playerId: "p2" },
    );
    expect(r.ok && r.state.owners).toEqual({ "feld-5": "p3" });
    expect(r.ok && r.state.money.p2).toBe(0);
    expect(r.ok && r.state.jail).toEqual({});
  });
  it("rejects removing a bankrupt player", () => {
    expect(host({ bankrupt: ["p2"] }, { type: "removePlayer", playerId: "p2" })).toEqual({
      ok: false,
      code: "PLAYER_REMOVED",
    });
  });
  it("ends the game when bankrupt and removed players leave fewer than 2", () => {
    const r = host({ bankrupt: ["p2"] }, { type: "removePlayer", playerId: "p3" });
    expect(r.ok && r.state.winnerIds).toEqual(["p1"]);
    expect(r.ok && r.events.map((e) => e.type)).toEqual(["playerRemoved", "gameEnded"]);
  });
  it("ends the game below 2 players", () => {
    const r = host({ removed: ["p2"] }, { type: "removePlayer", playerId: "p3" });
    expect(r.ok && r.state.winnerIds).toEqual(["p1"]);
    expect(r.ok && r.events.map((e) => e.type)).toEqual(["playerRemoved", "gameEnded"]);
  });
  it("clears resume when the removal ends the game", () => {
    const r = host(
      { removed: ["p2"], resume: { type: "phase", phase: "roll" } },
      { type: "removePlayer", playerId: "p3" },
    );
    expect(r.ok && r.state.winnerIds).toEqual(["p1"]);
    expect(r.ok && r.state.resume).toBeNull();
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

describe("debts", () => {
  const debt = (debtorId: string, to: string | null): import("./index.js").Debt => ({
    debtorId,
    creditors: [{ playerId: to, amount: 100 }],
    reason: "rent",
  });
  it("skipTurn in the debt phase makes the debtor bankrupt", () => {
    const r = host(
      {
        turnPhase: "debt",
        money: { p1: 10 },
        owners: { "feld-1": "p1" },
        debts: [debt("p1", "p2")],
        resume: { type: "phase", phase: "end" },
      },
      { type: "skipTurn", turn: 1 },
    );
    expect(r.ok && r.state.bankruptPlayerIds).toEqual(["p1"]);
    expect(r.ok && r.state.debts).toEqual([]);
    expect(r.ok && r.state.activePlayerId).toBe("p2");
    expect(r.ok && r.state.owners["feld-1"]).toBe("p2");
  });
  it("removing a debtor drops his debts and continues", () => {
    const r = host(
      {
        turnPhase: "debt",
        active: "p1",
        money: { p2: 10 },
        debts: [debt("p2", "p1")],
        resume: { type: "phase", phase: "end" },
      },
      { type: "removePlayer", playerId: "p2" },
    );
    expect(r.ok && r.state.debts).toEqual([]);
    expect(r.ok && r.state.turnPhase).toBe("end");
  });
  it("a removed creditor's share goes to the bank", () => {
    const r = host(
      {
        turnPhase: "debt",
        active: "p1",
        money: { p1: 10 },
        owners: { "feld-1": "p1", "feld-3": "p1" },
        debts: [debt("p1", "p2")],
        resume: { type: "phase", phase: "end" },
      },
      { type: "removePlayer", playerId: "p2" },
    );
    expect(r.ok && r.state.debts[0]?.creditors).toEqual([{ playerId: null, amount: 100 }]);
  });
  it("removal clears buildings, mortgages and interest marks", () => {
    const r = host(
      {
        owners: { "feld-5": "p2", "feld-7": "p2", "feld-1": "p3" },
        buildings: { "feld-5": 1, "feld-7": 1 },
        mortgaged: ["feld-1"],
        interestDue: ["feld-1"],
      },
      { type: "removePlayer", playerId: "p3" },
    );
    expect(r.ok && r.state.buildings).toEqual({ "feld-5": 1, "feld-7": 1 });
    expect(r.ok && r.state.mortgaged).toEqual([]);
    expect(r.ok && r.state.interestDue).toEqual([]);
    const r2 = host(
      { owners: { "feld-5": "p2" }, buildings: { "feld-5": 1 } },
      { type: "removePlayer", playerId: "p2" },
    );
    expect(r2.ok && r2.state.buildings).toEqual({});
  });
});
