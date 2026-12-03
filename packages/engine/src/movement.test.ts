import { describe, expect, it } from "vitest";
import { getBoard } from "./index.js";
import { createSeededRng } from "./index.js";
import type { GameEvent } from "./index.js";
import { moveAndResolve } from "./movement.js";
import { makeState } from "./testkit.js";

const board = getBoard("testbrett")!;

describe("moveAndResolve", () => {
  it("wrapping past start onto go-to-jail pays no start bonus", () => {
    const events: GameEvent[] = [];
    const s = moveAndResolve(
      makeState({ positions: { p1: 13 } }),
      board,
      "p1",
      15,
      events,
      createSeededRng(1),
    );
    expect(s.money.p1).toBe(1500);
    expect(s.positions.p1).toBe(4);
    expect(s.jail).toEqual({ p1: 0 });
    expect(s.turnPhase).toBe("end");
    expect(events.some((e) => e.type === "passedStart")).toBe(false);
    expect(events).toEqual([{ type: "sentToJail", playerId: "p1", reason: "square" }]);
  });
});

describe("moveAndResolve movement rules", () => {
  it("moving forward onto start pays the bonus", () => {
    const events: GameEvent[] = [];
    const s = moveAndResolve(
      makeState({ positions: { p1: 13 } }),
      board,
      "p1",
      3,
      events,
      createSeededRng(1),
    );
    expect(s.positions.p1).toBe(0);
    expect(s.money.p1).toBe(1700);
  });
  it("moving backward wraps around and never pays the start bonus", () => {
    const events: GameEvent[] = [];
    const s = moveAndResolve(
      makeState({ positions: { p1: 1 } }),
      board,
      "p1",
      -3,
      events,
      createSeededRng(1),
    );
    expect(s.positions.p1).toBe(14);
    expect(s.money.p1).toBe(1500);
    expect(events.some((e) => e.type === "passedStart")).toBe(false);
  });
  it("landing on a card square draws a card after the start bonus", () => {
    const events: GameEvent[] = [];
    const s = moveAndResolve(
      makeState({ positions: { p1: 14 } }),
      board,
      "p1",
      4,
      events,
      createSeededRng(1),
    );
    expect(s.positions.p1).toBe(5);
    expect(events.map((e) => e.type).slice(0, 2)).toEqual(["passedStart", "cardDrawn"]);
  });
});
