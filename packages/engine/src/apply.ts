import { getBoard } from "./board-data.js";
import { nextTurn } from "./turn.js";
import type { Action, ActionResult, GameEvent, GameState, PlayerId, Rng } from "./types.js";

const fail = (code: Extract<ActionResult, { ok: false }>["code"]): ActionResult => ({
  ok: false,
  code,
});

/** Applies one player's action. Rule violations are returned, never thrown. The input state is not changed. */
export function applyAction(
  state: GameState,
  playerId: PlayerId,
  action: Action,
  rng: Rng,
): ActionResult {
  if (state.winnerIds.length > 0) return fail("GAME_OVER");
  if (playerId !== state.activePlayerId) return fail("NOT_YOUR_TURN");
  switch (action.type) {
    case "rollDice": {
      if (state.turnPhase !== "roll") return fail("WRONG_PHASE");
      const board = getBoard(state.boardId);
      if (!board) return fail("UNKNOWN_BOARD");
      const d1 = rng.int(6) + 1;
      const d2 = rng.int(6) + 1;
      const total = d1 + d2;
      const from = state.positions[playerId] ?? 0;
      const to = (from + total) % board.squares.length;
      const seq = state.rollSeq + 1;
      const next: GameState = {
        ...state,
        positions: { ...state.positions, [playerId]: to },
        lastRoll: { seq, playerId, dice: [d1, d2], total, from, to },
        rollSeq: seq,
        turnPhase: "end",
      };
      const events: GameEvent[] = [
        { type: "diceRolled", playerId, dice: [d1, d2], total, from, to },
      ];
      return { ok: true, state: next, events };
    }
    case "endTurn": {
      if (state.turnPhase !== "end") return fail("WRONG_PHASE");
      const events: GameEvent[] = [{ type: "turnEnded", playerId, turn: state.turn }];
      return { ok: true, state: nextTurn(state, events), events };
    }
    default:
      return fail("UNKNOWN_ACTION");
  }
}
