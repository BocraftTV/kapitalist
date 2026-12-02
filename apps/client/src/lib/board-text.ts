import type { BoardDefinition } from "@kapitalist/engine/board-data";
import { formatMoney } from "./money.js";

/** Owner ID of a property square, or undefined (free, not a property, unknown index). Lookup only. */
export function ownerOf(
  board: BoardDefinition,
  index: number,
  owners: Record<string, string>,
): string | undefined {
  const sq = board.squares[index];
  if (!sq || sq.kind !== "property") return undefined;
  return Object.hasOwn(owners, sq.id) ? owners[sq.id] : undefined;
}

/** Screen reader label of a square, e.g. "Kranufer, 200 K$, Grundmiete 24 K$, frei". */
export function squareLabel(
  board: BoardDefinition,
  index: number,
  owners: Record<string, string>,
  nameOf: (playerId: string) => string,
): string {
  const sq = board.squares[index];
  if (!sq) return "";
  if (sq.kind !== "property") return sq.name;
  const owner = ownerOf(board, index, owners);
  const status = owner === undefined ? "frei" : `gehört ${nameOf(owner)}`;
  return `${sq.name}, ${formatMoney(sq.price)}, Grundmiete ${formatMoney(sq.rent)}, ${status}`;
}
