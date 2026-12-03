import type { DeckDef } from "../cards/types.js";
import { lindenhafenDecks } from "./lindenhafen.cards.js";
import { testbrettDecks } from "./testbrett.cards.js";
import { testhafenDecks } from "./testhafen.cards.js";

export {
  getBoard,
  boardIds,
  DEFAULT_BOARD_ID,
  testbrett,
  lindenhafen,
  testhafen,
} from "./registry.js";

const decks: Record<string, DeckDef[]> = {
  testbrett: testbrettDecks,
  lindenhafen: lindenhafenDecks,
  testhafen: testhafenDecks,
};

export function getDecks(boardId: string): DeckDef[] | undefined {
  return Object.hasOwn(decks, boardId) ? decks[boardId] : undefined;
}
