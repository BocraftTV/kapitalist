// Text-free board registry used by all rule modules; card texts live in board-data.ts only.
import type { BoardDefinition } from "../board/types.js";
import { lindenhafen } from "./lindenhafen.board.js";
import { testbrett } from "./testbrett.board.js";
import { testhafen } from "./testhafen.board.js";

export { testbrett, lindenhafen, testhafen };

export const DEFAULT_BOARD_ID = "lindenhafen";

const boards: Record<string, BoardDefinition> = {
  [testbrett.id]: testbrett,
  [lindenhafen.id]: lindenhafen,
  [testhafen.id]: testhafen,
};

export const boardIds: readonly string[] = Object.keys(boards);

export function getBoard(id: string): BoardDefinition | undefined {
  return Object.hasOwn(boards, id) ? boards[id] : undefined;
}
