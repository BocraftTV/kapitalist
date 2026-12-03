import type { BoardDefinition } from "./board/types.js";
import { FERRY_RENTS, HOTEL_LEVEL, UTILITY_MULTIPLIERS } from "./rules/constants.js";
import type { GameState, PlayerId } from "./types.js";

/** Number of ferries the player owns (mortgaged ones included). */
export function ferryCount(board: BoardDefinition, state: GameState, ownerId: PlayerId): number {
  return board.squares.filter((s) => s.kind === "ferry" && state.owners[s.id] === ownerId).length;
}

/**
 * Current factor of a utility square: 0 if it is not a utility, free or mortgaged, else the factor
 * for the number of utilities the owner holds (mortgaged ones included).
 */
export function utilityFactor(
  board: BoardDefinition,
  state: GameState,
  squareIndex: number,
): number {
  const square = board.squares[squareIndex];
  if (!square || square.kind !== "utility") return 0;
  const owner = state.owners[square.id];
  if (owner === undefined || state.mortgaged.includes(square.id)) return 0;
  const count = board.squares.filter(
    (s) => s.kind === "utility" && state.owners[s.id] === owner,
  ).length;
  return UTILITY_MULTIPLIERS[Math.min(count, UTILITY_MULTIPLIERS.length) - 1] ?? 0;
}

/**
 * Rent for the square on `squareIndex` with its current owner. 0 for free squares, mortgaged
 * squares and other kinds. Properties: with buildings the ladder applies; without, the base rent,
 * doubled if the owner holds the whole group and no square of it is mortgaged (R4). Ferries: by
 * the number of ferries owned. Utilities: `diceTotal` times the utility factor.
 */
export function rentFor(
  board: BoardDefinition,
  state: GameState,
  squareIndex: number,
  diceTotal = 0,
): number {
  const square = board.squares[squareIndex];
  if (!square) return 0;
  if (square.kind === "utility") return utilityFactor(board, state, squareIndex) * diceTotal;
  if (square.kind !== "property" && square.kind !== "ferry") return 0;
  const owner = state.owners[square.id];
  if (owner === undefined) return 0;
  if (state.mortgaged.includes(square.id)) return 0;
  if (square.kind === "ferry") {
    const count = ferryCount(board, state, owner);
    return FERRY_RENTS[Math.min(count, FERRY_RENTS.length) - 1] ?? 0;
  }
  const level = state.buildings[square.id] ?? 0;
  if (level > 0) return square.buildRents[Math.min(level, HOTEL_LEVEL) - 1] ?? square.rent;
  const whole = board.squares.every(
    (s) =>
      s.kind !== "property" ||
      s.groupId !== square.groupId ||
      (state.owners[s.id] === owner && !state.mortgaged.includes(s.id)),
  );
  return whole ? square.rent * 2 : square.rent;
}
