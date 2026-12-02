import { STATE_VERSION, acceptStoredState } from "@kapitalist/engine";
import type { GameState } from "@kapitalist/engine";
import type { RoomRow, Store } from "./store.js";

/** Logger with the one method used here; the log line carries codes and version numbers only. */
export interface StateLog {
  warn(obj: Record<string, unknown>, msg: string): void;
}

export interface LoadedState {
  /** Null while the room has no game, or after the stored game was rejected. */
  state: GameState | null;
  /** True if this call ended the room because the stored state is unsupported. */
  ended: boolean;
}

/**
 * Loads a room's game state. A stored state with another `stateVersion` (or unreadable JSON) is not loaded:
 * the room is ended (`finished`, state deleted) and nothing but the code and version numbers is logged.
 * No migration, no rewrite.
 */
export function loadState(store: Store, room: RoomRow, now: number, log?: StateLog): LoadedState {
  if (!room.stateJson) return { state: null, ended: false };
  let raw: unknown = null;
  try {
    raw = JSON.parse(room.stateJson) as unknown;
  } catch {
    raw = null;
  }
  const result = acceptStoredState(raw);
  if (result.ok) return { state: result.state, ended: false };
  log?.warn(
    { code: result.code, found: result.found, supported: STATE_VERSION },
    "stored game state rejected",
  );
  store.endGame(room.id, now);
  return { state: null, ended: true };
}
