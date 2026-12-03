import type { BoardDefinition } from "./board/types.js";
import { AUCTION_MIN_BID, AUCTION_STEP } from "./rules/constants.js";
import type { ActionResult, GameEvent, GameState, PlayerId } from "./types.js";

/**
 * Lowest bid the current bidder may place: the minimum, or the high bid plus one step.
 * Placeholder until the auction rules land; `null` when no auction is running.
 */
function minBidOf(state: GameState): number | null {
  if (state.auction === null) return null;
  return Math.max(AUCTION_MIN_BID, state.auction.highBid + AUCTION_STEP);
}

/** Places a bid (not implemented yet). */
export function placeBid(_state: GameState, _playerId: PlayerId, _amount: number): ActionResult {
  return { ok: false, code: "WRONG_PHASE" };
}

/** The current bidder gives up the auction (not implemented yet). */
export function passAuction(_state: GameState, _playerId: PlayerId): ActionResult {
  return { ok: false, code: "WRONG_PHASE" };
}

/** What the viewer may do in an auction right now. */
export function auctionOptions(
  _state: GameState,
  _viewerId: PlayerId,
): { bid: boolean; passAuction: boolean; minBid: number | null } {
  return { bid: false, passAuction: false, minBid: minBidOf(_state) };
}

/** Starts the next queued auction, if any (identity until the auction rules land). */
export function startNextAuction(
  state: GameState,
  _board: BoardDefinition,
  _events: GameEvent[],
): GameState {
  return state;
}
