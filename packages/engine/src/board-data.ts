// Pure data entry point: board definitions only, no rule logic. Card texts are display data. The client imports this.
import type { BoardDefinition } from "./board/types.js";
import { lindenhafen } from "./boards/lindenhafen.board.js";
import { lindenhafenCardTexts } from "./boards/lindenhafen.card-texts.js";
import { testbrett } from "./boards/testbrett.board.js";
import { testbrettCardTexts } from "./boards/testbrett.card-texts.js";

export type { BoardDefinition, GroupDef, Square } from "./board/types.js";
export { testbrett, lindenhafen };

export const DEFAULT_BOARD_ID = "lindenhafen";

const boards: Record<string, BoardDefinition> = {
  [testbrett.id]: testbrett,
  [lindenhafen.id]: lindenhafen,
};

export const boardIds: readonly string[] = Object.keys(boards);

export function getBoard(id: string): BoardDefinition | undefined {
  return Object.hasOwn(boards, id) ? boards[id] : undefined;
}

const cardTexts: Record<string, Record<string, string>> = {
  [testbrett.id]: testbrettCardTexts,
  [lindenhafen.id]: lindenhafenCardTexts,
};

/** German display text of a card, or undefined for an unknown board or card. */
export function getCardText(boardId: string, cardId: string): string | undefined {
  if (!Object.hasOwn(cardTexts, boardId)) return undefined;
  const texts = cardTexts[boardId]!;
  return Object.hasOwn(texts, cardId) ? texts[cardId] : undefined;
}
