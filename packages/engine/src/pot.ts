import type { Debt, GameEvent, GameState, PlayerId, SquareIndex } from "./types.js";

/** Whether the bank share of a debt of this reason goes into the pot (variant "Topf"). */
export function paysIntoPot(state: GameState, reason: Debt["reason"]): boolean {
  return state.rules.pot && (reason === "tax" || reason === "jailFee");
}

/** Pays the whole pot to the player who landed on a blank square (only with the variant, pot > 0). */
export function collectPot(
  state: GameState,
  playerId: PlayerId,
  square: SquareIndex,
  events: GameEvent[],
): GameState {
  if (!state.rules.pot || state.pot <= 0) return state;
  const amount = state.pot;
  events.push({ type: "potWon", playerId, square, amount });
  return {
    ...state,
    pot: 0,
    money: { ...state.money, [playerId]: (state.money[playerId] ?? 0) + amount },
  };
}
