import { describe, expect, it } from "vitest";
import { getBoard } from "./index.js";
import type { GameEvent } from "./index.js";
import { moveAndResolve } from "./movement.js";
import { makeState } from "./testkit.js";

const board = getBoard("testbrett")!;

describe("moveAndResolve", () => {
  it("wrapping past start onto go-to-jail pays no start bonus", () => {
    const events: GameEvent[] = [];
    const s = moveAndResolve(makeState({ positions: { p1: 13 } }), board, "p1", 15, events);
    expect(s.money.p1).toBe(1500);
    expect(s.positions.p1).toBe(4);
    expect(s.jail).toEqual({ p1: 0 });
    expect(s.turnPhase).toBe("end");
    expect(events.some((e) => e.type === "passedStart")).toBe(false);
    expect(events).toEqual([{ type: "sentToJail", playerId: "p1", reason: "square" }]);
  });
});
