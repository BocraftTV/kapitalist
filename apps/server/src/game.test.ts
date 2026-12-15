import { describe, expect, it } from "vitest";
import { createSeededRng } from "@kapitalist/engine";
import type { GameState } from "@kapitalist/engine";
import { kapitalistGame } from "./game.js";
import type { PlayerRow } from "./store.js";

function row(id: string, seat: number): PlayerRow {
  return {
    id,
    roomId: "ROOM01",
    name: id,
    tokenHash: "h",
    seat,
    isHost: seat === 0,
    removed: false,
  };
}

function started(): GameState {
  const players = [row("p1", 0), row("p2", 1), row("p3", 2)];
  const result = kapitalistGame.start(players, { pot: false }, createSeededRng(11));
  if (!result.ok) throw new Error("start failed");
  return result.state;
}

describe("kapitalistGame", () => {
  it("starts a lindenhafen game with start money and a permuted order", () => {
    const state = started();
    expect(state.boardId).toBe("lindenhafen");
    expect(state.money).toEqual({ p1: 1500, p2: 1500, p3: 1500 });
    expect([...state.playerOrder].sort()).toEqual(["p1", "p2", "p3"]);
  });

  it("does not count a bankrupt player as removed", () => {
    const state = { ...started(), bankruptPlayerIds: ["p2"] };
    expect(kapitalistGame.isRemoved(state, "p2")).toBe(false);
  });

  it("answers the removal of a bankrupt player with PLAYER_REMOVED", () => {
    const state = { ...started(), bankruptPlayerIds: ["p2"] };
    const result = kapitalistGame.host(
      state,
      { type: "removePlayer", playerId: "p2" },
      createSeededRng(1),
    );
    expect(result).toEqual({ ok: false, code: "PLAYER_REMOVED" });
  });

  it("is finished with a winner and playing without", () => {
    const state = started();
    expect(kapitalistGame.statusOf(state)).toBe("playing");
    expect(kapitalistGame.statusOf({ ...state, winnerIds: ["p1"] })).toBe("finished");
  });
});
