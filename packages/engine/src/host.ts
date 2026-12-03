import { alivePlayers, omit } from "./economy.js";
import { appendLog } from "./log.js";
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
export function applyHostAction(state: GameState, action: HostAction, rng: Rng): ActionResult {
  const result = applyHostActionInner(state, action, rng);
  return result.ok ? { ...result, state: appendLog(result.state, result.events) } : result;
}

function applyHostActionInner(state: GameState, action: HostAction, _rng: Rng): ActionResult {
  if (state.winnerIds.length > 0) return fail("GAME_OVER");
  switch (action.type) {
    case "skipTurn": {
      if (action.turn !== state.turn) return fail("STALE_TURN");
      const events: GameEvent[] = [];
      if (state.turnPhase === "buy") {
        const square = state.positions[state.activePlayerId] ?? 0;
        events.push({ type: "offerLapsed", playerId: state.activePlayerId, square });
      }
      events.push({ type: "turnSkipped", playerId: state.activePlayerId, turn: state.turn });
      return { ok: true, state: nextTurn(state, events), events };
    }
    case "removePlayer": {
      const id = action.playerId;
      if (!state.playerOrder.includes(id)) return fail("UNKNOWN_PLAYER");
      if (state.removedPlayerIds.includes(id) || state.bankruptPlayerIds.includes(id))
        return fail("PLAYER_REMOVED");
      const events: GameEvent[] = [{ type: "playerRemoved", playerId: id }];
      // The money goes to the bank and the properties become free.
      const owners: Record<string, string> = {};
      for (const [squareId, owner] of Object.entries(state.owners))
        if (owner !== id) owners[squareId] = owner;
      const removed: GameState = {
        ...state,
        money: { ...state.money, [id]: 0 },
        owners,
        jail: omit(state.jail, id),
        removedPlayerIds: [...state.removedPlayerIds, id],
      };
      const alive = alivePlayers(removed);
      if (alive.length < 2) {
        events.push({ type: "gameEnded", winnerIds: alive });
        return { ok: true, state: { ...removed, winnerIds: alive }, events };
      }
      if (id === state.activePlayerId)
        return { ok: true, state: nextTurn(removed, events), events };
      return { ok: true, state: removed, events };
    }
    default:
      return fail("UNKNOWN_ACTION");
  }
}
