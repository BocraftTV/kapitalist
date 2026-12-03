import { describe, expect, it } from "vitest";
import {
  applyAction,
  applyHostAction,
  createGame,
  createSeededRng,
  defaultRules,
} from "./index.js";
import { getBoard } from "./board-data.js";
import { appendLog } from "./log.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import { EVENT_LOG_SIZE } from "./rules/constants.js";
import type { GameEvent } from "./index.js";

const ended = (turn: number): GameEvent => ({ type: "turnEnded", playerId: "p1", turn });

describe("event log", () => {
  it("starts with gameStarted and turnStarted", () => {
    const r = createGame({
      board: getBoard("testbrett")!,
      rules: defaultRules,
      playerIds: ["a", "b"],
      rng: createSeededRng(1),
    });
    if (!r.ok) throw new Error("setup failed");
    expect(r.state.log).toEqual(r.events.map((event, i) => ({ seq: i + 1, event })));
  });
  it("appends exactly the events of an accepted action", () => {
    const s = makeState({ turnPhase: "end" });
    const r = applyAction(s, "p1", { type: "endTurn" }, createDiceRng([]));
    if (!r.ok) throw new Error("rejected");
    expect(r.state.log.map((e) => e.event)).toEqual(r.events);
    expect(r.state.logSeq).toBe(r.events.length);
  });
  it("changes nothing on a rejected action", () => {
    const s = makeState();
    const r = applyAction(s, "p2", { type: "rollDice" }, createDiceRng([]));
    expect(r.ok).toBe(false);
    expect(s.log).toEqual([]);
    expect(s.logSeq).toBe(0);
  });
  it("logs host actions", () => {
    const r = applyHostAction(makeState(), { type: "skipTurn", turn: 1 }, createDiceRng([]));
    if (!r.ok) throw new Error("rejected");
    expect(r.state.log.map((e) => e.event)).toEqual(r.events);
  });
  it("keeps the last entries with strictly increasing seq", () => {
    let s = makeState();
    for (let i = 0; i < 25; i++) s = appendLog(s, [ended(i), ended(i)]);
    expect(s.log).toHaveLength(EVENT_LOG_SIZE);
    expect(s.logSeq).toBe(50);
    expect(s.log[0]!.seq).toBe(21);
    for (let i = 1; i < s.log.length; i++) expect(s.log[i]!.seq).toBe(s.log[i - 1]!.seq + 1);
  });
  it("does not change its input", () => {
    const s = makeState();
    const t = appendLog(s, [ended(1)]);
    expect(s.log).toEqual([]);
    expect(t.log).toHaveLength(1);
    expect(appendLog(s, [])).toBe(s);
  });
});
