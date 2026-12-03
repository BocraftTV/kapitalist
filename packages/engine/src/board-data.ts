// Pure data entry point: board definitions only, no rule logic. Card texts are display data. The client imports this.
import { lindenhafenCardTexts } from "./boards/lindenhafen.card-texts.js";
import { testbrettCardTexts } from "./boards/testbrett.card-texts.js";
import { testhafenCardTexts } from "./boards/testhafen.card-texts.js";
import { lindenhafen, testbrett, testhafen } from "./boards/registry.js";

export type { BoardDefinition, GroupDef, Square, OwnableSquare } from "./board/types.js";
export { isOwnable } from "./board/types.js";
export {
  getBoard,
  boardIds,
  DEFAULT_BOARD_ID,
  testbrett,
  lindenhafen,
  testhafen,
} from "./boards/registry.js";

const cardTexts: Record<string, Record<string, string>> = {
  [testbrett.id]: testbrettCardTexts,
  [lindenhafen.id]: lindenhafenCardTexts,
  [testhafen.id]: testhafenCardTexts,
};

/** German display text of a card, or undefined for an unknown board or card. */
export function getCardText(boardId: string, cardId: string): string | undefined {
  if (!Object.hasOwn(cardTexts, boardId)) return undefined;
  const texts = cardTexts[boardId]!;
  return Object.hasOwn(texts, cardId) ? texts[cardId] : undefined;
}
