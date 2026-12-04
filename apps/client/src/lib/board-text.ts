import { isOwnable, type BoardDefinition } from "@kapitalist/engine/board-data";
import { formatMoney } from "./money.js";

/** Owner ID of an ownable square (property, ferry, utility), or undefined (free, not a property, unknown index). Lookup only. */
export function ownerOf(
  board: BoardDefinition,
  index: number,
  owners: Record<string, string>,
): string | undefined {
  const sq = board.squares[index];
  if (!isOwnable(sq)) return undefined;
  return Object.hasOwn(owners, sq.id) ? owners[sq.id] : undefined;
}

/** Screen reader label of a square, e.g. "Kranufer, 200 K$, Grundmiete 24 K$, frei". */
export function squareLabel(
  board: BoardDefinition,
  index: number,
  owners: Record<string, string>,
  nameOf: (playerId: string) => string,
  estate: { buildings?: Record<string, number>; mortgaged?: string[] } = {},
): string {
  const sq = board.squares[index];
  if (!sq) return "";
  if (sq.kind === "tax") return `${sq.name}, Steuer ${formatMoney(sq.amount)}`;
  if (!isOwnable(sq)) return sq.name;
  const owner = ownerOf(board, index, owners);
  const status = owner === undefined ? "frei" : `gehört ${nameOf(owner)}`;
  const parts =
    sq.kind === "property"
      ? [sq.name, formatMoney(sq.price), `Grundmiete ${formatMoney(sq.rent)}`, status]
      : [sq.name, sq.kind === "ferry" ? "Fähranleger" : "Werk", formatMoney(sq.price), status];
  if (sq.kind === "property") {
    const level = buildingText(estate.buildings?.[sq.id] ?? 0);
    if (level) parts.push(level);
  }
  if (estate.mortgaged?.includes(sq.id)) parts.push("mit Hypothek");
  return parts.join(", ");
}

/** "1 Haus", "2 Häuser", "Hotel"; empty string for level 0. */
export function buildingText(level: number): string {
  if (level <= 0) return "";
  if (level >= 5) return "Hotel";
  return level === 1 ? "1 Haus" : `${level} Häuser`;
}

/** Short roll summary for the zoom bar, e.g. "3 + 5 = 8". Values come from the view. */
export function rollSummary(roll: { dice: [number, number]; total: number }): string {
  return `${roll.dice[0]} + ${roll.dice[1]} = ${roll.total}`;
}
