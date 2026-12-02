import type { BoardDefinition } from "../board/types.js";
import type { DeckDef } from "./types.js";

export type DecksValidation = { ok: true } | { ok: false; errors: string[] };

export function validateDecks(board: BoardDefinition, decks: DeckDef[]): DecksValidation {
  const errors: string[] = [];
  const wanted = new Set(board.deckIds);
  const seenDecks = new Set<string>();
  for (const d of decks) {
    if (!wanted.has(d.id)) errors.push(`unknown deck ${d.id}`);
    if (seenDecks.has(d.id)) errors.push(`duplicate deck ${d.id}`);
    seenDecks.add(d.id);
    if (d.name.trim() === "") errors.push(`deck ${d.id} has an empty name`);
  }
  for (const id of board.deckIds) {
    if (!seenDecks.has(id)) errors.push(`missing deck ${id}`);
  }
  const squareIds = new Set(board.squares.map((s) => s.id));
  const cardIds = new Set<string>();
  for (const d of decks) {
    for (const c of d.cards) {
      if (cardIds.has(c.id)) errors.push(`duplicate card id: ${c.id}`);
      cardIds.add(c.id);
      if (c.effect.type === "moveTo") {
        if (!squareIds.has(c.effect.squareId)) {
          errors.push(`card ${c.id} moves to unknown square ${c.effect.squareId}`);
        }
      } else if (c.effect.type === "moveBy") {
        const n = c.effect.steps;
        if (!Number.isInteger(n) || n === 0 || Math.abs(n) >= board.squares.length) {
          errors.push(`card ${c.id} has invalid steps ${n}`);
        }
      }
    }
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
