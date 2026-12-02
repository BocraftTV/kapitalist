import type { DeckDef } from "../cards/types.js";
import { lindenhafenDecks } from "./lindenhafen.cards.js";
import { testbrettDecks } from "./testbrett.cards.js";

export { getBoard, boardIds, DEFAULT_BOARD_ID, testbrett, lindenhafen } from "../board-data.js";

const decks: Record<string, DeckDef[]> = {
  testbrett: testbrettDecks,
  lindenhafen: lindenhafenDecks,
};

export function getDecks(boardId: string): DeckDef[] | undefined {
  return Object.hasOwn(decks, boardId) ? decks[boardId] : undefined;
}
