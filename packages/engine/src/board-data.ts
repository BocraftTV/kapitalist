// Pure data entry point: board definitions only, no rule logic, no cards. The client imports this.
import type { BoardDefinition } from "./board/types.js";
import { lindenhafen } from "./boards/lindenhafen.board.js";
import { testbrett } from "./boards/testbrett.board.js";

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
