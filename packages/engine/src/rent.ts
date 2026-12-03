import type { BoardDefinition } from "./board/types.js";
import type { GameState } from "./types.js";

/**
 * Rent for the property on `squareIndex` with its current owner. 0 for free squares, mortgaged
 * squares and non-properties. With buildings the ladder applies; without, the base rent, doubled
 * if the owner holds the whole group and no square of it is mortgaged (R4).
 */
export function rentFor(board: BoardDefinition, state: GameState, squareIndex: number): number {
  const square = board.squares[squareIndex];
  if (!square || square.kind !== "property") return 0;
  const owner = state.owners[square.id];
  if (owner === undefined) return 0;
  if (state.mortgaged.includes(square.id)) return 0;
  const level = state.buildings[square.id] ?? 0;
  if (level > 0) return square.buildRents[Math.min(level, 5) - 1] ?? square.rent;
  const whole = board.squares.every(
    (s) =>
      s.kind !== "property" ||
      s.groupId !== square.groupId ||
      (state.owners[s.id] === owner && !state.mortgaged.includes(s.id)),
  );
  return whole ? square.rent * 2 : square.rent;
}
