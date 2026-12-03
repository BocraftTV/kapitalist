import type { BoardDefinition } from "./board/types.js";
import type { GameState } from "./types.js";

/**
 * Rent for the property on `squareIndex` with its current owner: the base rent, doubled if the
 * owner holds every property square of the group. 0 for free squares and non-properties.
 */
export function rentFor(board: BoardDefinition, state: GameState, squareIndex: number): number {
  const square = board.squares[squareIndex];
  if (!square || square.kind !== "property") return 0;
  const owner = state.owners[square.id];
  if (owner === undefined) return 0;
  const complete = board.squares.every(
    (s) => s.kind !== "property" || s.groupId !== square.groupId || state.owners[s.id] === owner,
  );
  return complete ? square.rent * 2 : square.rent;
}
