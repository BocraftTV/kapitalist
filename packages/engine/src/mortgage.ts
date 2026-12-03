import type { ActionResult, GameState, PlayerId } from "./types.js";

/** Takes a mortgage on a square. Not playable yet. */
export function mortgage(_state: GameState, _playerId: PlayerId, _squareId: string): ActionResult {
  return { ok: false, code: "UNKNOWN_ACTION" };
}

/** Redeems a mortgaged square. Not playable yet. */
export function redeem(_state: GameState, _playerId: PlayerId, _squareId: string): ActionResult {
  return { ok: false, code: "UNKNOWN_ACTION" };
}

/** Squares the viewer may mortgage or redeem right now. */
export function mortgageOptions(
  _state: GameState,
  _viewerId: PlayerId,
): { mortgage: string[]; redeem: string[] } {
  return { mortgage: [], redeem: [] };
}
