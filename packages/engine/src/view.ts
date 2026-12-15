import { isOwnable } from "./board/types.js";
import { getBoard } from "./boards/registry.js";
import { actorOf } from "./actor.js";
import { buildingOptions, supplyLeft } from "./building.js";
import { auctionOptions } from "./auction.js";
import { jailCardOptions } from "./cards.js";
import { debtOptions } from "./debt.js";
import { alivePlayers } from "./economy.js";
import { mortgageOptions } from "./mortgage.js";
import { rentFor, utilityFactor } from "./rent.js";
import { allPropertyTerms } from "./terms.js";
import { tradeInterest, tradeOptions, tradeableSquares } from "./trade.js";
import { FERRY_RENTS, JAIL_FEE, UTILITY_MULTIPLIERS } from "./rules/constants.js";
import type { GameState, GameView, PlayerId } from "./types.js";

/** The only way state leaves the engine: a field-by-field copy, never `secret` or `stateVersion`. */
export function viewFor(state: GameState, playerId: PlayerId): GameView {
  const deckCounts: Record<string, number> = {};
  for (const [id, cards] of Object.entries(state.secret.decks)) deckCounts[id] = cards.length;
  const canAct =
    state.winnerIds.length === 0 &&
    playerId === actorOf(state) &&
    alivePlayers(state).includes(playerId);
  const phase = state.turnPhase;
  const board = getBoard(state.boardId);
  const rents: Record<string, number> = {};
  const utilityFactors: Record<string, number> = {};
  if (board)
    board.squares.forEach((sq, index) => {
      if (state.owners[sq.id] === undefined) return;
      if (sq.kind === "utility") utilityFactors[sq.id] = utilityFactor(board, state, index);
      else rents[sq.id] = rentFor(board, state, index);
    });
  const debt = debtOptions(state, playerId);
  const auction = auctionOptions(state, playerId);
  const offerSquare = phase === "buy" ? (state.positions[state.activePlayerId] ?? 0) : null;
  const offered = offerSquare === null ? undefined : board?.squares[offerSquare];
  const price = isOwnable(offered) ? offered.price : Infinity;
  return {
    boardId: state.boardId,
    pot: state.rules.pot ? state.pot : null,
    playerOrder: [...state.playerOrder],
    activePlayerId: state.activePlayerId,
    turnPhase: phase,
    turn: state.turn,
    positions: { ...state.positions },
    lastRoll: state.lastRoll
      ? { ...state.lastRoll, dice: [state.lastRoll.dice[0], state.lastRoll.dice[1]] }
      : null,
    winnerIds: [...state.winnerIds],
    removedPlayerIds: [...state.removedPlayerIds],
    bankruptPlayerIds: [...state.bankruptPlayerIds],
    money: { ...state.money },
    owners: { ...state.owners },
    jail: { ...state.jail },
    doublesInTurn: state.doublesInTurn,
    buildings: { ...state.buildings },
    mortgaged: [...state.mortgaged],
    interestDue: [...state.interestDue],
    supply: supplyLeft(state),
    debts: state.debts.map((d) => ({
      ...d,
      creditors: d.creditors.map((c) => ({ ...c })),
    })),
    rents,
    ferryRents: [...FERRY_RENTS],
    utilityMultipliers: [...UTILITY_MULTIPLIERS],
    utilityFactors,
    terms: board ? allPropertyTerms(board, state) : {},
    log: JSON.parse(JSON.stringify(state.log)) as GameView["log"],
    offerSquare,
    jailFee: JAIL_FEE,
    deckCounts,
    auction: state.auction
      ? {
          square: state.auction.square,
          highBid: state.auction.highBid,
          highBidderId: state.auction.highBidderId,
          bidderId: state.auction.bidderId,
          passedIds: [...state.auction.passedIds],
          minBid: auction.minBid ?? 0,
        }
      : null,
    auctionQueue: [...state.auctionQueue],
    trade: state.trade
      ? {
          id: state.trade.id,
          fromId: state.trade.fromId,
          toId: state.trade.toId,
          offer: { ...state.trade.offer, squares: [...state.trade.offer.squares] },
          request: { ...state.trade.request, squares: [...state.trade.request.squares] },
          interest: board ? tradeInterest(state, board, state.trade) : { from: 0, to: 0 },
        }
      : null,
    tradeable: board ? tradeableSquares(state, board) : [],
    jailCards: Object.fromEntries(
      Object.entries(state.jailCards).map(([id, cards]) => [id, cards.length]),
    ),
    allowed: {
      rollDice: canAct && phase === "roll",
      endTurn: canAct && phase === "end",
      buyProperty: canAct && phase === "buy" && (state.money[playerId] ?? 0) >= price,
      declineProperty: canAct && phase === "buy",
      payJailFee:
        canAct &&
        phase === "roll" &&
        state.jail[playerId] !== undefined &&
        (state.money[playerId] ?? 0) >= JAIL_FEE,
      ...buildingOptions(state, playerId),
      ...mortgageOptions(state, playerId),
      ...debt,
      bid: auction.bid,
      passAuction: auction.passAuction,
      useJailCard: jailCardOptions(state, playerId),
      ...tradeOptions(state, playerId),
    },
  };
}
