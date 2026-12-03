import { EVENT_LOG_SIZE } from "./rules/constants.js";
import type { GameEvent, GameState } from "./types.js";

/** Appends events to the state log with running `seq` numbers; keeps the last `EVENT_LOG_SIZE`. */
export function appendLog(state: GameState, events: readonly GameEvent[]): GameState {
  if (events.length === 0) return state;
  let seq = state.logSeq;
  const added = events.map((event) => ({ seq: ++seq, event }));
  return { ...state, log: [...state.log, ...added].slice(-EVENT_LOG_SIZE), logSeq: seq };
}
