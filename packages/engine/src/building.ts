import { HOTEL_LEVEL, HOTEL_SUPPLY, HOUSE_SUPPLY } from "./rules/constants.js";
import type { ActionResult, GameState, PlayerId } from "./types.js";

/** Houses and hotels left in the bank, derived from the buildings standing. */
export function supplyLeft(state: GameState): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (const level of Object.values(state.buildings)) {
    if (level >= HOTEL_LEVEL) hotels += 1;
    else houses += level;
  }
  return { houses: HOUSE_SUPPLY - houses, hotels: HOTEL_SUPPLY - hotels };
}

/** Builds one level on a square. Not playable yet. */
export function build(_state: GameState, _playerId: PlayerId, _squareId: string): ActionResult {
  return { ok: false, code: "UNKNOWN_ACTION" };
}

/** Sells one level back to the bank. Not playable yet. */
export function sellBuilding(
  _state: GameState,
  _playerId: PlayerId,
  _squareId: string,
): ActionResult {
  return { ok: false, code: "UNKNOWN_ACTION" };
}

/** Squares on which the viewer may build or sell right now. */
export function buildingOptions(
  _state: GameState,
  _viewerId: PlayerId,
): { build: string[]; sellBuilding: string[] } {
  return { build: [], sellBuilding: [] };
}
