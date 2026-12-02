// German texts and lists for the player panel. Formatting only: all numbers come from the view.
import type { BoardDefinition } from "@kapitalist/engine/board-data";

export interface OwnedSquare {
  index: number;
  name: string;
  groupId: string;
}

/** The properties a player owns, in board order. `owners` maps property square IDs to player IDs. */
export function ownedSquares(
  board: BoardDefinition,
  owners: Record<string, string>,
  playerId: string,
): OwnedSquare[] {
  const out: OwnedSquare[] = [];
  board.squares.forEach((sq, index) => {
    if (sq.kind === "property" && owners[sq.id] === playerId) {
      out.push({ index, name: sq.name, groupId: sq.groupId });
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
