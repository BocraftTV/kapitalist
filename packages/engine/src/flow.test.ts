import { describe, expect, it } from "vitest";
import { getBoard } from "./index.js";
import type { Debt, GameEvent } from "./index.js";
import { charge } from "./debt.js";
import { settle } from "./flow.js";
import { makeState } from "./testkit.js";

const board = getBoard("testbrett")!;
const owes = (debtorId: string, to: string, amount: number): Debt => ({
  debtorId,
  creditors: [{ playerId: to, amount }],
  reason: "card",
});

describe("charge and settle", () => {
  it("pays what can be paid at once and queues the rest", () => {
    const events: GameEvent[] = [];
    const s = charge(
      makeState({ money: { p2: 10, p3: 1000 }, owners: { "feld-1": "p2", "feld-3": "p2" } }),
      board,
      [owes("p2", "p1", 100), owes("p3", "p1", 100)],
      { type: "phase", phase: "end" },
      events,
    );
    expect(s.money.p3).toBe(900);
    expect(s.money.p1).toBe(1600);
    expect(s.debts.map((d) => d.debtorId)).toEqual(["p2"]);
  });
  it("sends an uncoverable debtor bankrupt at once", () => {
    const events: GameEvent[] = [];
    const s = charge(
      makeState({ money: { p2: 10 } }),
      board,
      [owes("p2", "p1", 100)],
      { type: "phase", phase: "end" },
      events,
    );
    expect(s.bankruptPlayerIds).toEqual(["p2"]);
    expect(s.debts).toEqual([]);
    expect(s.turnPhase).toBe("end");
    expect(s.activePlayerId).toBe("p1");
  });
  it("processes two non-active debtors in order, then resumes", () => {
    const s0 = makeState({
      players: ["p1", "p2", "p3", "p4"],
      money: { p2: 80, p3: 80 },
      owners: { "feld-1": "p2", "feld-3": "p3" },
    });
    const events: GameEvent[] = [];
    let s = charge(
      s0,
      board,
      [owes("p2", "p1", 100), owes("p3", "p1", 100)],
      { type: "phase", phase: "roll" },
      events,
    );
    expect(s.turnPhase).toBe("debt");
    expect(s.debts.map((d) => d.debtorId)).toEqual(["p2", "p3"]);
    // p2 pays after raising money, p3 goes bankrupt.
    s = { ...s, money: { ...s.money, p2: 100 }, debts: s.debts.slice(1), resume: s.resume };
    s = settle(s, board, events);
    expect(s.debts[0]?.debtorId).toBe("p3");
    expect(s.turnPhase).toBe("debt");
    s = settle({ ...s, debts: [], resume: s.resume }, board, events);
    expect(s.turnPhase).toBe("roll");
    expect(s.resume).toBeNull();
    expect(s.activePlayerId).toBe("p1");
  });
  it("a bankrupt non-active debtor lets the queue go on", () => {
    const s0 = makeState({
      players: ["p1", "p2", "p3", "p4"],
      money: { p2: 10, p3: 80 },
      owners: { "feld-3": "p3" },
    });
    const events: GameEvent[] = [];
    const s = charge(
      s0,
      board,
      [owes("p2", "p1", 100), owes("p3", "p1", 100)],
      { type: "phase", phase: "end" },
      events,
    );
    expect(s.bankruptPlayerIds).toEqual(["p2"]);
    expect(s.debts.map((d) => d.debtorId)).toEqual(["p3"]);
    expect(s.turnPhase).toBe("debt");
    expect(s.activePlayerId).toBe("p1");
  });
});
