import { STATE_VERSION } from "./state-version.js";
import type { GameState, StoredStateErrorCode } from "./types.js";

export type StoredStateResult =
  { ok: true; state: GameState } | { ok: false; code: StoredStateErrorCode; found: number | null };

/**
 * Accepts a stored game state only if its `stateVersion` equals `STATE_VERSION`. No migration:
 * anything else is `STATE_UNSUPPORTED` and `found` carries the number seen, or `null`.
 */
export function acceptStoredState(raw: unknown): StoredStateResult {
  if (typeof raw !== "object" || raw === null) {
    return { ok: false, code: "STATE_UNSUPPORTED", found: null };
  }
  const version = (raw as { stateVersion?: unknown }).stateVersion;
  if (version === STATE_VERSION) return { ok: true, state: raw as GameState };
  return {
    ok: false,
    code: "STATE_UNSUPPORTED",
    found: typeof version === "number" ? version : null,
  };
}
