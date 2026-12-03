import { HOTEL_LEVEL, HOTEL_SUPPLY, HOUSE_SUPPLY } from "./rules/constants.js";
import { actorOf } from "./actor.js";
import { getBoard } from "./boards/registry.js";
import type { BoardDefinition } from "./board/types.js";
import { propertyTerms } from "./terms.js";
import type { ActionErrorCode, ActionResult, GameEvent, GameState, PlayerId } from "./types.js";

/** Houses and hotels left in the bank, derived from the buildings standing. */
export function supplyLeft(state: GameState): { houses: number; hotels: number } {
  let houses = 0;
  let hotels = 0;
  for (const level of Object.values(state.buildings)) {
    if (level >= HOTEL_LEVEL) hotels += 1;
    else houses += level;
  }
  return { houses: HOUSE_SUPPLY - houses, hotels: HOTEL_SUPPLY - hotels };
}

type Property = Extract<BoardDefinition["squares"][number], { kind: "property" }>;

interface Found {
  board: BoardDefinition;
  square: Property;
  index: number;
  group: Property[];
}

function find(state: GameState, squareId: string): Found | ActionErrorCode {
  const board = getBoard(state.boardId);
  if (!board) return "UNKNOWN_BOARD";
  const index = board.squares.findIndex((s) => s.id === squareId);
  const square = board.squares[index];
  if (!square || square.kind !== "property") return "UNKNOWN_SQUARE";
  const group = board.squares.filter(
    (s): s is Property => s.kind === "property" && s.groupId === square.groupId,
  );
  return { board, square, index, group };
}

const levelOf = (state: GameState, squareId: string): number => state.buildings[squareId] ?? 0;

function buildPhaseOk(state: GameState): boolean {
  return state.turnPhase === "roll" || state.turnPhase === "end";
}

/** Error code for building on a square, ignoring phase and money; null if allowed. */
function buildBlock(state: GameState, playerId: PlayerId, f: Found): ActionErrorCode | null {
  if (state.owners[f.square.id] !== playerId) return "NOT_OWNER";
  if (f.group.some((s) => state.owners[s.id] !== playerId)) return "GROUP_INCOMPLETE";
  if (f.group.some((s) => state.mortgaged.includes(s.id))) return "GROUP_MORTGAGED";
  const level = levelOf(state, f.square.id);
  if (level >= HOTEL_LEVEL) return "MAX_LEVEL";
  if (f.group.some((s) => levelOf(state, s.id) < level)) return "UNEVEN_BUILDING";
  const supply = supplyLeft(state);
  if (level === HOTEL_LEVEL - 1 ? supply.hotels < 1 : supply.houses < 1) return "NO_SUPPLY";
  return null;
}

/** Error code for selling a level on a square, ignoring phase; null if allowed. */
function sellBlock(state: GameState, playerId: PlayerId, f: Found): ActionErrorCode | null {
  if (state.owners[f.square.id] !== playerId) return "NOT_OWNER";
  const level = levelOf(state, f.square.id);
  if (level < 1) return "NO_BUILDING";
  if (f.group.some((s) => levelOf(state, s.id) > level)) return "UNEVEN_BUILDING";
  // A hotel turns back into 4 houses; without them it is only sold whole in the debt phase.
  if (level === HOTEL_LEVEL && supplyLeft(state).houses < HOTEL_LEVEL - 1) {
    return state.turnPhase === "debt" ? null : "NO_SUPPLY";
  }
  return null;
}

/** True if selling this hotel removes it entirely (debt phase, fewer than 4 houses in supply). */
function wholeHotelSale(state: GameState, level: number): boolean {
  return (
    level === HOTEL_LEVEL &&
    state.turnPhase === "debt" &&
    supplyLeft(state).houses < HOTEL_LEVEL - 1
  );
}

function setLevel(state: GameState, squareId: string, level: number): Record<string, number> {
  const buildings = { ...state.buildings };
  if (level > 0) buildings[squareId] = level;
  else delete buildings[squareId];
  return buildings;
}

/** Builds one level on a square (R5, R6). Only the active player in phases `roll` and `end`. */
export function build(state: GameState, playerId: PlayerId, squareId: string): ActionResult {
  if (!buildPhaseOk(state)) return { ok: false, code: "WRONG_PHASE" };
  const f = find(state, squareId);
  if (typeof f === "string") return { ok: false, code: f };
  const block = buildBlock(state, playerId, f);
  if (block) return { ok: false, code: block };
  const group = f.board.groups.find((g) => g.id === f.square.groupId);
  const cost = group?.houseCost ?? 0;
  const money = state.money[playerId] ?? 0;
  if (money < cost) return { ok: false, code: "NOT_ENOUGH_MONEY" };
  const level = levelOf(state, squareId) + 1;
  const events: GameEvent[] = [{ type: "buildingBought", playerId, square: f.index, level, cost }];
  return {
    ok: true,
    state: {
      ...state,
      money: { ...state.money, [playerId]: money - cost },
      buildings: setLevel(state, squareId, level),
    },
    events,
  };
}

/** Sells one level back to the bank (R7). Active player in `roll`/`end`, current debtor in `debt`. */
export function sellBuilding(state: GameState, playerId: PlayerId, squareId: string): ActionResult {
  if (!buildPhaseOk(state) && state.turnPhase !== "debt") return { ok: false, code: "WRONG_PHASE" };
  const f = find(state, squareId);
  if (typeof f === "string") return { ok: false, code: f };
  const block = sellBlock(state, playerId, f);
  if (block) return { ok: false, code: block };
  const sell = propertyTerms(f.board, state, squareId)?.sell ?? 0;
  const from = levelOf(state, squareId);
  const whole = wholeHotelSale(state, from);
  const level = whole ? 0 : from - 1;
  const refund = whole ? from * sell : sell;
  const events: GameEvent[] = [
    { type: "buildingSold", playerId, square: f.index, from, level, refund },
  ];
  return {
    ok: true,
    state: {
      ...state,
      money: { ...state.money, [playerId]: (state.money[playerId] ?? 0) + refund },
      buildings: setLevel(state, squareId, level),
    },
    events,
  };
}

/** Squares on which the viewer may build or sell right now. */
export function buildingOptions(
  state: GameState,
  viewerId: PlayerId,
): { build: string[]; sellBuilding: string[] } {
  const none = { build: [], sellBuilding: [] };
  const board = getBoard(state.boardId);
  if (!board || state.winnerIds.length > 0 || actorOf(state) !== viewerId) return none;
  const canBuild = buildPhaseOk(state);
  const canSell = canBuild || state.turnPhase === "debt";
  const out: { build: string[]; sellBuilding: string[] } = { build: [], sellBuilding: [] };
  if (!canSell) return out;
  for (const sq of board.squares) {
    if (sq.kind !== "property" || state.owners[sq.id] !== viewerId) continue;
    const f = find(state, sq.id);
    if (typeof f === "string") continue;
    if (canBuild && buildBlock(state, viewerId, f) === null) {
      const cost = board.groups.find((g) => g.id === sq.groupId)?.houseCost ?? 0;
      if ((state.money[viewerId] ?? 0) >= cost) out.build.push(sq.id);
    }
    if (sellBlock(state, viewerId, f) === null) out.sellBuilding.push(sq.id);
  }
  return out;
}
