// German texts and lists for the player panel. Formatting only: all numbers come from the view.
import type { BoardDefinition } from "@kapitalist/engine/board-data";

export interface OwnedSquare {
  index: number;
  name: string;
  kind: "property" | "ferry" | "utility";
  /** `null` for ferries and utilities. */
  groupId: string | null;
}

/** The squares (properties, ferries, utilities) a player owns, in board order. `owners` maps property square IDs to player IDs. */
export function ownedSquares(
  board: BoardDefinition,
  owners: Record<string, string>,
  playerId: string,
): OwnedSquare[] {
  const out: OwnedSquare[] = [];
  board.squares.forEach((sq, index) => {
    if (owners[sq.id] !== playerId) return;
    if (sq.kind === "property")
      out.push({ index, name: sq.name, kind: "property", groupId: sq.groupId });
    else if (sq.kind === "ferry" || sq.kind === "utility") {
      out.push({ index, name: sq.name, kind: sq.kind, groupId: null });
    }
  });
  return out;
}

/** `undefined` = not in jail. */
export function jailText(attempts: number | undefined): string | null {
  if (attempts === undefined) return null;
  if (attempts === 0) return "im Gefängnis";
  return `im Gefängnis (${attempts} ${attempts === 1 ? "Fehlversuch" : "Fehlversuche"})`;
}

export function propertyCountText(n: number): string {
  if (n === 0) return "keine Grundstücke";
  return n === 1 ? "1 Grundstück" : `${n} Grundstücke`;
}
