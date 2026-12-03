import { getBoard } from "./boards/registry.js";
import type { BoardDefinition } from "./board/types.js";
import { alivePlayers } from "./economy.js";
import { settle } from "./flow.js";
import { AUCTION_MIN_BID, AUCTION_STEP } from "./rules/constants.js";
import type { ActionResult, GameEvent, GameState, PlayerId, Rng } from "./types.js";

/** Lowest bid the current bidder may place: the minimum, or the high bid plus one step. */
function minBidOf(state: GameState): number | null {
  if (state.auction === null) return null;
  return Math.max(AUCTION_MIN_BID, state.auction.highBid + AUCTION_STEP);
}

/** Next player after `from` in seat order (cyclic, `from` itself last) who has not passed and is not the high bidder. */
function nextBidder(state: GameState, from: PlayerId): PlayerId | null {
  const auction = state.auction;
  if (!auction) return null;
  const alive = alivePlayers(state);
  const order = state.playerOrder;
  const start = order.indexOf(from);
  for (let i = 1; i <= order.length; i++) {
    const id = order[(start + i) % order.length]!;
    if (alive.includes(id) && !auction.passedIds.includes(id) && id !== auction.highBidderId)
      return id;
  }
  return null;
}

/**
 * Moves a running auction forward from `from`: players who cannot afford the next minimum pass
 * automatically; the auction ends when nobody is left to bid (the high bidder wins, or the square
 * stays free without a bid). Leaves `auction: null` when it ended; the caller settles the flow.
 */
function advance(
  state: GameState,
  board: BoardDefinition,
  from: PlayerId,
  events: GameEvent[],
): GameState {
  let s = state;
  let cursor = from;
  for (;;) {
    const auction = s.auction;
    if (!auction) return s;
    const candidate = nextBidder(s, cursor);
    if (candidate === null) {
      if (auction.highBidderId !== null) {
        const winner = auction.highBidderId;
        const sq = board.squares[auction.square];
        events.push({
          type: "auctionWon",
          playerId: winner,
          square: auction.square,
          amount: auction.highBid,
        });
        return {
          ...s,
          money: { ...s.money, [winner]: (s.money[winner] ?? 0) - auction.highBid },
          owners: sq ? { ...s.owners, [sq.id]: winner } : s.owners,
          auction: null,
        };
      }
      events.push({ type: "auctionEnded", square: auction.square, reason: "noBids" });
      return { ...s, auction: null };
    }
    const minBid = Math.max(AUCTION_MIN_BID, auction.highBid + AUCTION_STEP);
    if ((s.money[candidate] ?? 0) < minBid) {
      events.push({ type: "auctionPassed", playerId: candidate, auto: true });
      s = { ...s, auction: { ...auction, passedIds: [...auction.passedIds, candidate] } };
      cursor = candidate;
      continue;
    }
    return { ...s, turnPhase: "auction", auction: { ...auction, bidderId: candidate } };
  }
}

/** Opens an auction for a square, starting with the first player after the active player. */
export function startAuction(
  state: GameState,
  board: BoardDefinition,
  square: number,
  reason: "declined" | "bankruptcy",
  events: GameEvent[],
): GameState {
  events.push({ type: "auctionStarted", square, reason });
  const s: GameState = {
    ...state,
    turnPhase: "auction",
    auction: {
      square,
      highBid: 0,
      highBidderId: null,
      bidderId: state.activePlayerId,
      passedIds: [],
    },
  };
  return advance(s, board, state.activePlayerId, events);
}

/** Starts the next queued auction (bankruptcy squares) unless one is running or the queue is empty. */
export function startNextAuction(
  state: GameState,
  board: BoardDefinition,
  events: GameEvent[],
): GameState {
  if (state.auction !== null || state.auctionQueue.length === 0) return state;
  const [square, ...rest] = state.auctionQueue;
  return startAuction({ ...state, auctionQueue: rest }, board, square!, "bankruptcy", events);
}

/** Ends the running auction without a winner (the square stays free). */
export function cancelAuction(state: GameState, events: GameEvent[]): GameState {
  if (!state.auction) return state;
  events.push({ type: "auctionEnded", square: state.auction.square, reason: "cancelled" });
  return { ...state, auction: null };
}

/** Marks a player as passed in the running auction and moves on if it was his turn. */
export function passPlayer(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
  auto: boolean,
  events: GameEvent[],
): GameState {
  const auction = state.auction;
  if (!auction || auction.passedIds.includes(playerId)) return state;
  events.push({ type: "auctionPassed", playerId, auto });
  const s = { ...state, auction: { ...auction, passedIds: [...auction.passedIds, playerId] } };
  return auction.bidderId === playerId ? advance(s, board, playerId, events) : s;
}

/** Places a bid: at least the minimum bid, at most the bidder's cash. */
export function placeBid(
  state: GameState,
  playerId: PlayerId,
  amount: number,
  rng: Rng,
): ActionResult {
  const auction = state.auction;
  if (state.turnPhase !== "auction" || !auction) return { ok: false, code: "WRONG_PHASE" };
  if (auction.bidderId !== playerId) return { ok: false, code: "NOT_YOUR_TURN" };
  const board = getBoard(state.boardId);
  if (!board) return { ok: false, code: "UNKNOWN_BOARD" };
  const min = minBidOf(state)!;
  if (!Number.isInteger(amount) || amount < min) return { ok: false, code: "BID_TOO_LOW" };
  if (amount > (state.money[playerId] ?? 0)) return { ok: false, code: "NOT_ENOUGH_MONEY" };
  const events: GameEvent[] = [{ type: "bidPlaced", playerId, amount }];
  const s = advance(
    { ...state, auction: { ...auction, highBid: amount, highBidderId: playerId } },
    board,
    playerId,
    events,
  );
  return { ok: true, state: settle(s, board, events, rng), events };
}

/** The current bidder gives up the auction for good. */
export function passAuction(state: GameState, playerId: PlayerId, rng: Rng): ActionResult {
  const auction = state.auction;
  if (state.turnPhase !== "auction" || !auction) return { ok: false, code: "WRONG_PHASE" };
  if (auction.bidderId !== playerId) return { ok: false, code: "NOT_YOUR_TURN" };
  const board = getBoard(state.boardId);
  if (!board) return { ok: false, code: "UNKNOWN_BOARD" };
  const events: GameEvent[] = [];
  const s = passPlayer(state, board, playerId, false, events);
  return { ok: true, state: settle(s, board, events, rng), events };
}

/** What the viewer may do in an auction right now. */
export function auctionOptions(
  state: GameState,
  viewerId: PlayerId,
): { bid: boolean; passAuction: boolean; minBid: number | null } {
  const minBid = minBidOf(state);
  const mine =
    state.winnerIds.length === 0 &&
    state.turnPhase === "auction" &&
    state.auction !== null &&
    state.auction.bidderId === viewerId;
  return {
    bid: mine && minBid !== null && (state.money[viewerId] ?? 0) >= minBid,
    passAuction: mine,
    minBid,
  };
}
