import type { GameEvent, GameState } from "./types.js";

/**
 * Starts the next turn: the next player after the active one in seat order who is neither removed
 * nor bankrupt. Resets the phase and `doublesInTurn`. `lastRoll` is kept, so `rollSeq` and
 * `lastRoll.seq` never reset. Appends `turnStarted` to `events`.
 */
export function nextTurn(state: GameState, events: GameEvent[]): GameState {
  const order = state.playerOrder;
  const start = order.indexOf(state.activePlayerId);
  let next = state.activePlayerId;
  for (let i = 1; i <= order.length; i++) {
    const candidate = order[(start + i) % order.length]!;
    if (
      !state.removedPlayerIds.includes(candidate) &&
      !state.bankruptPlayerIds.includes(candidate)
    ) {
      next = candidate;
      break;
    }
  }
  const turn = state.turn + 1;
  events.push({ type: "turnStarted", playerId: next, turn });
  return { ...state, activePlayerId: next, turnPhase: "roll", turn, doublesInTurn: 0 };
}
