import { nextTurn } from "./turn.js";
import type { ActionResult, GameEvent, GameState, HostAction, Rng } from "./types.js";

const fail = (code: Extract<ActionResult, { ok: false }>["code"]): ActionResult => ({
  ok: false,
  code,
});

/**
 * Applies a host action. Check order: `GAME_OVER` first, then the action's own checks.
 * The host is not a player here; the server decides who may call this.
 */
export function applyHostAction(state: GameState, action: HostAction, _rng: Rng): ActionResult {
  if (state.winnerIds.length > 0) return fail("GAME_OVER");
  switch (action.type) {
    case "skipTurn": {
      if (action.turn !== state.turn) return fail("STALE_TURN");
      const events: GameEvent[] = [
        { type: "turnSkipped", playerId: state.activePlayerId, turn: state.turn },
      ];
      return { ok: true, state: nextTurn(state, events), events };
    }
    case "removePlayer": {
      if (!state.playerOrder.includes(action.playerId)) return fail("UNKNOWN_PLAYER");
      if (state.removedPlayerIds.includes(action.playerId)) return fail("PLAYER_REMOVED");
      const events: GameEvent[] = [{ type: "playerRemoved", playerId: action.playerId }];
      const removed: GameState = {
        ...state,
        removedPlayerIds: [...state.removedPlayerIds, action.playerId],
      };
      const remaining = removed.playerOrder.filter((id) => !removed.removedPlayerIds.includes(id));
      // Placeholder (docs/rules.md): fewer than 2 players left ends the game.
      if (remaining.length < 2) {
        events.push({ type: "gameEnded", winnerIds: remaining });
        return { ok: true, state: { ...removed, winnerIds: remaining }, events };
      }
      if (action.playerId === state.activePlayerId)
        return { ok: true, state: nextTurn(removed, events), events };
      return { ok: true, state: removed, events };
    }
    default:
      return fail("UNKNOWN_ACTION");
  }
}
