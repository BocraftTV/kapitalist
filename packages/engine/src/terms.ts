import { isOwnable, type BoardDefinition } from "./board/types.js";
import {
  BUILDING_REFUND_PERCENT,
  MORTGAGE_INTEREST_PERCENT,
  MORTGAGE_PERCENT,
} from "./rules/constants.js";
import type { GameState } from "./types.js";

export interface PropertyTerms {
  /** Paid out when the square is mortgaged. */
  mortgage: number;
  /** Paid to redeem it; includes the second interest for squares in `interestDue`. */
  redeem: number;
  /** Refund per building level sold to the bank. */
  sell: number;
}

/** Mortgage, redeem and sale amounts of a property square; undefined for other squares. */
export function propertyTerms(
  board: BoardDefinition,
  state: GameState,
  squareId: string,
): PropertyTerms | undefined {
  const square = board.squares.find((s) => s.id === squareId);
  if (!isOwnable(square)) return undefined;
  const group =
    square.kind === "property" ? board.groups.find((g) => g.id === square.groupId) : undefined;
  const value = Math.floor((square.price * MORTGAGE_PERCENT) / 100);
  const interest = Math.ceil((value * MORTGAGE_INTEREST_PERCENT) / 100);
  const open = state.interestDue.includes(squareId);
  return {
    mortgage: value,
    redeem: value + interest * (open ? 2 : 1),
    sell: Math.floor(((group?.houseCost ?? 0) * BUILDING_REFUND_PERCENT) / 100),
  };
}

/** Terms of every owned property square. */
export function allPropertyTerms(
  board: BoardDefinition,
  state: GameState,
): Record<string, PropertyTerms> {
  const out: Record<string, PropertyTerms> = {};
  for (const squareId of Object.keys(state.owners)) {
    const terms = propertyTerms(board, state, squareId);
    if (terms) out[squareId] = terms;
  }
  return out;
}
