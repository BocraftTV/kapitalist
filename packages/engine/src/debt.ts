import type { ActionResult, GameState, PlayerId } from "./types.js";

/** Pays the current debt in full. Not playable yet. */
export function payDebt(_state: GameState, _playerId: PlayerId): ActionResult {
  return { ok: false, code: "UNKNOWN_ACTION" };
}

/** The current debtor gives up. Not playable yet. */
export function declareBankruptcyAction(_state: GameState, _playerId: PlayerId): ActionResult {
  return { ok: false, code: "UNKNOWN_ACTION" };
}

/** What the viewer may do about debts right now. */
export function debtOptions(
  _state: GameState,
  _viewerId: PlayerId,
): { payDebt: boolean; declareBankruptcy: boolean } {
  return { payDebt: false, declareBankruptcy: false };
}
