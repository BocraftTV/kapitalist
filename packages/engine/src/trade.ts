import { isOwnable, type BoardDefinition } from "./board/types.js";
import { getBoard } from "./boards/registry.js";
import { actorOf } from "./actor.js";
import { TRADE_INTEREST_PERCENT } from "./rules/constants.js";
import { propertyTerms } from "./terms.js";
import type {
  ActionErrorCode,
  ActionResult,
  GameEvent,
  GameState,
  PlayerId,
  Trade,
  TradeSide,
} from "./types.js";

const fail = (code: ActionErrorCode): ActionResult => ({ ok: false, code });

type LapseReason = Extract<GameEvent, { type: "tradeLapsed" }>["reason"];

/** Neither removed nor bankrupt and seated at this table. */
function isAlive(state: GameState, id: PlayerId): boolean {
  return (
    state.playerOrder.includes(id) &&
    !state.removedPlayerIds.includes(id) &&
    !state.bankruptPlayerIds.includes(id)
  );
}

/** Whether any square of the group of this property has buildings. */
function groupHasBuildings(board: BoardDefinition, state: GameState, squareId: string): boolean {
  const square = board.squares.find((s) => s.id === squareId);
  if (!square || square.kind !== "property") return false;
  return board.squares.some(
    (s) =>
      s.kind === "property" && s.groupId === square.groupId && (state.buildings[s.id] ?? 0) > 0,
  );
}

const isCount = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0;

/** Step 3 of `proposeTrade`: shape of both sides. */
function wellFormed(offer: TradeSide, request: TradeSide): boolean {
  const sides = [offer, request];
  for (const side of sides) {
    if (typeof side !== "object" || side === null) return false;
    if (!isCount(side.money) || !isCount(side.jailCards) || !Array.isArray(side.squares))
      return false;
    if (side.squares.some((id) => typeof id !== "string")) return false;
    if (new Set(side.squares).size !== side.squares.length) return false;
  }
  return !offer.squares.some((id) => request.squares.includes(id));
}

/** Steps 5-7: squares, money and Freibriefe of both sides against the current state. */
function holdingsCheck(
  state: GameState,
  board: BoardDefinition,
  fromId: PlayerId,
  toId: PlayerId,
  offer: TradeSide,
  request: TradeSide,
): ActionErrorCode | null {
  const sides: [PlayerId, TradeSide][] = [
    [fromId, offer],
    [toId, request],
  ];
  for (const [giver, side] of sides)
    for (const squareId of side.squares) {
      if (!isOwnable(board.squares.find((s) => s.id === squareId))) return "UNKNOWN_SQUARE";
      if (state.owners[squareId] !== giver) return "NOT_OWNER";
      if (groupHasBuildings(board, state, squareId)) return "HAS_BUILDINGS";
    }
  for (const [giver, side] of sides)
    if (side.money > (state.money[giver] ?? 0)) return "NOT_ENOUGH_MONEY";
  for (const [giver, side] of sides)
    if (side.jailCards > (state.jailCards[giver]?.length ?? 0)) return "NO_JAIL_CARD";
  return null;
}

/** Interest for one received mortgaged square: a share of its mortgage value, rounded up. */
function squareInterest(board: BoardDefinition, state: GameState, squareId: string): number {
  const value = propertyTerms(board, state, squareId)?.mortgage ?? 0;
  return Math.ceil((value * TRADE_INTEREST_PERCENT) / 100);
}

/**
 * Interest each side pays on acceptance: `from` is the proposer (for the mortgaged squares of
 * `request`), `to` the recipient (for the mortgaged squares of `offer`).
 */
export function tradeInterest(
  state: GameState,
  board: BoardDefinition,
  trade: Pick<Trade, "offer" | "request">,
): { from: number; to: number } {
  const sum = (side: TradeSide) =>
    side.squares
      .filter((id) => state.mortgaged.includes(id))
      .reduce((total, id) => total + squareInterest(board, state, id), 0);
  return { from: sum(trade.request), to: sum(trade.offer) };
}

/** Cash of both sides after the swap is enough for the interest. */
function interestAffordable(
  state: GameState,
  board: BoardDefinition,
  fromId: PlayerId,
  toId: PlayerId,
  offer: TradeSide,
  request: TradeSide,
): boolean {
  const interest = tradeInterest(state, board, { offer, request });
  const fromCash = (state.money[fromId] ?? 0) - offer.money + request.money;
  const toCash = (state.money[toId] ?? 0) - request.money + offer.money;
  return fromCash >= interest.from && toCash >= interest.to;
}

/** Closes the offer and restores the phase it interrupted. */
export function closeTrade(state: GameState): GameState {
  const trade = state.trade;
  if (trade === null) return state;
  return { ...state, trade: null, turnPhase: trade.resumePhase };
}

/** Closes the offer without a trade and appends `tradeLapsed`. */
export function lapseTrade(state: GameState, reason: LapseReason, events: GameEvent[]): GameState {
  const trade = state.trade;
  if (trade === null) return state;
  events.push({
    type: "tradeLapsed",
    tradeId: trade.id,
    playerId: trade.fromId,
    partnerId: trade.toId,
    reason,
  });
  return closeTrade(state);
}

const copySide = (side: TradeSide): TradeSide => ({
  money: side.money,
  squares: [...side.squares],
  jailCards: side.jailCards,
});

/** Opens an offer from the actor; see docs/rules.md section 9 for the check order. */
export function proposeTrade(
  state: GameState,
  playerId: PlayerId,
  partnerId: PlayerId,
  offer: TradeSide,
  request: TradeSide,
): ActionResult {
  const phase = state.turnPhase;
  if (phase !== "roll" && phase !== "end" && phase !== "debt") return fail("WRONG_PHASE");
  if (typeof partnerId !== "string" || partnerId === playerId || !isAlive(state, partnerId))
    return fail("INVALID_PARTNER");
  if (!wellFormed(offer, request)) return fail("INVALID_TRADE");
  if (
    offer.money === 0 &&
    offer.squares.length === 0 &&
    offer.jailCards === 0 &&
    request.money === 0 &&
    request.squares.length === 0 &&
    request.jailCards === 0
  )
    return fail("EMPTY_TRADE");
  const board = getBoard(state.boardId);
  if (!board) return fail("UNKNOWN_BOARD");
  const held = holdingsCheck(state, board, playerId, partnerId, offer, request);
  if (held !== null) return fail(held);
  if (!interestAffordable(state, board, playerId, partnerId, offer, request))
    return fail("NOT_ENOUGH_MONEY");
  const id = state.tradeSeq + 1;
  const trade: Trade = {
    id,
    fromId: playerId,
    toId: partnerId,
    offer: copySide(offer),
    request: copySide(request),
    resumePhase: phase,
  };
  return {
    ok: true,
    state: { ...state, trade, tradeSeq: id, turnPhase: "trade" },
    events: [
      {
        type: "tradeProposed",
        tradeId: id,
        playerId,
        partnerId,
        offer: copySide(offer),
        request: copySide(request),
      },
    ],
  };
}

/** `ok` when the swap would happen, `invalid` when the offer lapses, `interest` when cash is short. */
function evaluate(
  state: GameState,
  board: BoardDefinition,
  trade: Trade,
): "ok" | "invalid" | "interest" {
  if (!isAlive(state, trade.fromId) || !isAlive(state, trade.toId)) return "invalid";
  if (holdingsCheck(state, board, trade.fromId, trade.toId, trade.offer, trade.request) !== null)
    return "invalid";
  return interestAffordable(state, board, trade.fromId, trade.toId, trade.offer, trade.request)
    ? "ok"
    : "interest";
}

/** Moves the first `count` Freibriefe of `giver` to `receiver`. */
function moveJailCards(
  state: GameState,
  giver: PlayerId,
  receiver: PlayerId,
  count: number,
): GameState {
  if (count <= 0) return state;
  const cards = state.jailCards[giver] ?? [];
  const jailCards = { ...state.jailCards };
  const rest = cards.slice(count);
  if (rest.length > 0) jailCards[giver] = rest;
  else delete jailCards[giver];
  jailCards[receiver] = [...(jailCards[receiver] ?? []), ...cards.slice(0, count)];
  return { ...state, jailCards };
}

/** The recipient accepts: swaps everything, charges the interest, closes the offer. */
export function acceptTrade(state: GameState, playerId: PlayerId, tradeId: number): ActionResult {
  const trade = state.trade;
  if (trade === null || playerId !== trade.toId) return fail("WRONG_PHASE");
  if (tradeId !== trade.id) return fail("STALE_TRADE");
  const board = getBoard(state.boardId);
  if (!board) return fail("UNKNOWN_BOARD");
  const verdict = evaluate(state, board, trade);
  const events: GameEvent[] = [];
  if (verdict === "invalid")
    return { ok: true, state: lapseTrade(state, "invalid", events), events };
  if (verdict === "interest") return fail("NOT_ENOUGH_MONEY");
  const { fromId, toId, offer, request } = trade;
  const money = { ...state.money };
  money[fromId] = (money[fromId] ?? 0) - offer.money + request.money;
  money[toId] = (money[toId] ?? 0) - request.money + offer.money;
  const owners = { ...state.owners };
  for (const id of offer.squares) owners[id] = toId;
  for (const id of request.squares) owners[id] = fromId;
  const moved = new Set([...offer.squares, ...request.squares]);
  events.push({
    type: "tradeAccepted",
    tradeId: trade.id,
    playerId: toId,
    partnerId: fromId,
    offer: copySide(offer),
    request: copySide(request),
  });
  board.squares.forEach((sq, index) => {
    if (!moved.has(sq.id) || !state.mortgaged.includes(sq.id)) return;
    const receiver = offer.squares.includes(sq.id) ? toId : fromId;
    const amount = squareInterest(board, state, sq.id);
    money[receiver] = (money[receiver] ?? 0) - amount;
    events.push({ type: "mortgageInterestPaid", playerId: receiver, square: index, amount });
  });
  let next: GameState = {
    ...state,
    money,
    owners,
    interestDue: state.interestDue.filter((id) => !moved.has(id)),
  };
  next = moveJailCards(next, fromId, toId, offer.jailCards);
  next = moveJailCards(next, toId, fromId, request.jailCards);
  return { ok: true, state: closeTrade(next), events };
}

/** The recipient declines. */
export function declineTrade(state: GameState, playerId: PlayerId, tradeId: number): ActionResult {
  const trade = state.trade;
  if (trade === null || playerId !== trade.toId) return fail("WRONG_PHASE");
  if (tradeId !== trade.id) return fail("STALE_TRADE");
  return {
    ok: true,
    state: closeTrade(state),
    events: [
      { type: "tradeDeclined", tradeId: trade.id, playerId: trade.toId, partnerId: trade.fromId },
    ],
  };
}

/** The proposer withdraws. */
export function withdrawTrade(state: GameState, playerId: PlayerId): ActionResult {
  const trade = state.trade;
  if (trade === null || playerId !== trade.fromId) return fail("WRONG_PHASE");
  return {
    ok: true,
    state: closeTrade(state),
    events: [
      { type: "tradeWithdrawn", tradeId: trade.id, playerId: trade.fromId, partnerId: trade.toId },
    ],
  };
}

/** Owned ownable square IDs in board order whose group has no buildings (ferries and works always). */
export function tradeableSquares(state: GameState, board: BoardDefinition): string[] {
  return board.squares
    .filter(
      (sq) =>
        isOwnable(sq) &&
        state.owners[sq.id] !== undefined &&
        !groupHasBuildings(board, state, sq.id),
    )
    .map((sq) => sq.id);
}

/** What the viewer may do about trades right now; mirrors the trade actions. */
export function tradeOptions(
  state: GameState,
  viewerId: PlayerId,
): { proposeTrade: string[]; acceptTrade: boolean; declineTrade: boolean; withdrawTrade: boolean } {
  const none = { proposeTrade: [], acceptTrade: false, declineTrade: false, withdrawTrade: false };
  if (state.winnerIds.length > 0 || !isAlive(state, viewerId)) return none;
  const trade = state.trade;
  if (trade !== null) {
    const board = getBoard(state.boardId);
    return {
      proposeTrade: [],
      acceptTrade:
        viewerId === trade.toId && board !== undefined && evaluate(state, board, trade) === "ok",
      declineTrade: viewerId === trade.toId,
      withdrawTrade: viewerId === trade.fromId,
    };
  }
  const phase = state.turnPhase;
  if (viewerId !== actorOf(state) || (phase !== "roll" && phase !== "end" && phase !== "debt"))
    return none;
  return {
    ...none,
    proposeTrade: state.playerOrder.filter((id) => id !== viewerId && isAlive(state, id)),
  };
}
