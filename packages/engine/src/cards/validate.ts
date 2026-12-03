import type { BoardDefinition } from "../board/types.js";
import type { DeckDef } from "./types.js";

export type DecksValidation = { ok: true } | { ok: false; errors: string[] };

const positive = (n: number): boolean => Number.isInteger(n) && n > 0;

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
  const cardSquares = new Set<number>();
  board.squares.forEach((sq, i) => {
    if (sq.kind === "card") cardSquares.add(i);
  });
  const size = board.squares.length;
  const cardIds = new Set<string>();
  for (const d of decks) {
    if (d.cards.filter((c) => c.effect.type === "jailFree").length > 1)
      errors.push(`deck ${d.id} has more than one jailFree card`);
    for (const c of d.cards) {
      if (cardIds.has(c.id)) errors.push(`duplicate card id: ${c.id}`);
      cardIds.add(c.id);
      if (c.effect.type === "moveTo") {
        const targetId = c.effect.squareId;
        const target = board.squares.find((sq) => sq.id === targetId);
        if (!squareIds.has(c.effect.squareId) || !target) {
          errors.push(`card ${c.id} moves to unknown square ${c.effect.squareId}`);
        } else if (target.kind === "card" || target.kind === "goToJail") {
          errors.push(`card ${c.id} moves to forbidden square ${c.effect.squareId}`);
        }
      } else if (c.effect.type === "moveBy") {
        const n = c.effect.steps;
        if (!Number.isInteger(n) || n === 0 || Math.abs(n) >= board.squares.length) {
          errors.push(`card ${c.id} has invalid steps ${n}`);
        } else {
          for (const from of cardSquares) {
            if (cardSquares.has((((from + n) % size) + size) % size)) {
              errors.push(`card ${c.id} moves from a card square onto a card square`);
              break;
            }
          }
        }
      } else if (c.effect.type === "moveToNearest") {
        const kind = c.effect.kind;
        if (kind !== "ferry" && kind !== "utility") {
          errors.push(`card ${c.id} has an invalid nearest kind`);
        } else if (!board.squares.some((sq) => sq.kind === kind)) {
          errors.push(`card ${c.id} moves to the nearest ${kind}, but the board has none`);
        }
      } else if (
        c.effect.type === "receive" ||
        c.effect.type === "pay" ||
        c.effect.type === "payEachPlayer" ||
        c.effect.type === "collectFromEachPlayer"
      ) {
        if (!positive(c.effect.amount)) errors.push(`card ${c.id} has invalid amount`);
      } else if (c.effect.type === "payPerBuilding") {
        if (!positive(c.effect.perHouse) || !positive(c.effect.perHotel)) {
          errors.push(`card ${c.id} has invalid amount`);
        }
      }
    }
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
