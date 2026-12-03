import type { GameState, PlayerId } from "./types.js";

/** The player who may act now: the recipient in phase `trade`, the bidder in phase `auction`, the current debtor in phase `debt`, else the active player. */
export function actorOf(state: GameState): PlayerId {
  if (state.turnPhase === "trade" && state.trade !== null) return state.trade.toId;
  if (state.turnPhase === "auction" && state.auction !== null) return state.auction.bidderId;
  if (state.turnPhase === "debt" && state.debts.length > 0) return state.debts[0]!.debtorId;
  return state.activePlayerId;
}
