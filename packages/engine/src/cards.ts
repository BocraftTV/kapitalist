import type { ActionResult, GameState, PlayerId } from "./types.js";

/** The player uses a held Freibrief (not implemented yet). */
export function useJailCard(_state: GameState, _playerId: PlayerId): ActionResult {
  return { ok: false, code: "NO_JAIL_CARD" };
}

/** Whether the viewer may use a Freibrief right now. */
export function jailCardOptions(_state: GameState, _viewerId: PlayerId): boolean {
  return false;
}

/**
 * Takes the Freibrief cards away from a player who leaves the game. `heirId` is the single
 * creditor who inherits them, or `null` when they go back under their draw piles (identity until
 * the card rules land).
 */
export function releaseJailCards(
  state: GameState,
  _playerId: PlayerId,
  _heirId: PlayerId | null,
): GameState {
  return state;
}
