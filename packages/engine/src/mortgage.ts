import { isOwnable } from "./board/types.js";
import { getBoard } from "./boards/registry.js";
import { actorOf } from "./actor.js";
import type { BoardDefinition } from "./board/types.js";
import { propertyTerms } from "./terms.js";
import type { ActionErrorCode, ActionResult, GameState, PlayerId } from "./types.js";

const fail = (code: ActionErrorCode): ActionResult => ({ ok: false, code });

/** Whether any square of the group of this property has buildings. */
function groupHasBuildings(board: BoardDefinition, state: GameState, squareId: string): boolean {
  const square = board.squares.find((s) => s.id === squareId);
  if (!square || square.kind !== "property") return false;
  return board.squares.some(
    (s) =>
      s.kind === "property" && s.groupId === square.groupId && (state.buildings[s.id] ?? 0) > 0,
  );
}

/** Checks shared by both actions; returns the square index or an error code. */
function check(
  state: GameState,
  playerId: PlayerId,
  squareId: string,
): { board: BoardDefinition; index: number } | ActionErrorCode {
  const board = getBoard(state.boardId);
  if (!board) return "UNKNOWN_BOARD";
  const index = board.squares.findIndex((s) => s.id === squareId);
  if (index < 0 || !isOwnable(board.squares[index])) return "UNKNOWN_SQUARE";
  if (state.owners[squareId] !== playerId) return "NOT_OWNER";
  return { board, index };
}

/** Takes a mortgage on a square (phases `roll`/`end` for the active player, `debt` for the debtor): the bank pays out the mortgage value (R11, R13). */
export function mortgage(state: GameState, playerId: PlayerId, squareId: string): ActionResult {
  if (!["roll", "end", "debt"].includes(state.turnPhase)) return fail("WRONG_PHASE");
  const c = check(state, playerId, squareId);
  if (typeof c === "string") return fail(c);
  if (state.mortgaged.includes(squareId)) return fail("ALREADY_MORTGAGED");
  if (groupHasBuildings(c.board, state, squareId)) return fail("HAS_BUILDINGS");
  const amount = propertyTerms(c.board, state, squareId)!.mortgage;
  return {
    ok: true,
    state: {
      ...state,
      money: { ...state.money, [playerId]: (state.money[playerId] ?? 0) + amount },
      mortgaged: [...state.mortgaged, squareId],
    },
    events: [{ type: "mortgageTaken", playerId, square: c.index, amount }],
  };
}

/** Redeems a mortgaged square (phases `roll`/`end` only); open takeover interest is cleared and paid (R12). */
export function redeem(state: GameState, playerId: PlayerId, squareId: string): ActionResult {
  if (state.turnPhase !== "roll" && state.turnPhase !== "end") return fail("WRONG_PHASE");
  const c = check(state, playerId, squareId);
  if (typeof c === "string") return fail(c);
  if (!state.mortgaged.includes(squareId)) return fail("NOT_MORTGAGED");
  const amount = propertyTerms(c.board, state, squareId)!.redeem;
  const money = state.money[playerId] ?? 0;
  if (money < amount) return fail("NOT_ENOUGH_MONEY");
  return {
    ok: true,
    state: {
      ...state,
      money: { ...state.money, [playerId]: money - amount },
      mortgaged: state.mortgaged.filter((id) => id !== squareId),
      interestDue: state.interestDue.filter((id) => id !== squareId),
    },
    events: [{ type: "mortgageRedeemed", playerId, square: c.index, amount }],
  };
}

/** Squares the viewer may mortgage or redeem right now; mirrors `mortgage` and `redeem`. */
export function mortgageOptions(
  state: GameState,
  viewerId: PlayerId,
): { mortgage: string[]; redeem: string[] } {
  const out = { mortgage: [] as string[], redeem: [] as string[] };
  if (state.winnerIds.length > 0 || viewerId !== actorOf(state)) return out;
  for (const [squareId, owner] of Object.entries(state.owners)) {
    if (owner !== viewerId) continue;
    if (mortgage(state, viewerId, squareId).ok) out.mortgage.push(squareId);
    if (redeem(state, viewerId, squareId).ok) out.redeem.push(squareId);
  }
  return out;
}
