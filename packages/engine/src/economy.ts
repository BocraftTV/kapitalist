import { isOwnable, type BoardDefinition } from "./board/types.js";
import { releaseJailCards } from "./cards.js";
import { propertyTerms } from "./terms.js";
import { lapseTrade } from "./trade.js";
import { nextTurn } from "./turn.js";
import type { GameEvent, GameState, PlayerId } from "./types.js";

/** Players in seat order who are neither removed nor bankrupt. */
export function alivePlayers(state: GameState): PlayerId[] {
  return state.playerOrder.filter(
    (id) => !state.removedPlayerIds.includes(id) && !state.bankruptPlayerIds.includes(id),
  );
}

/** Copy of a record without one key. */
export function omit<V>(record: Record<string, V>, key: string): Record<string, V> {
  const copy = { ...record };
  delete copy[key];
  return copy;
}

/**
 * Settles the assets of a bankrupt player and marks him bankrupt; does not change the turn.
 * One player creditor and no bank share (§10.2): buildings are sold to the bank, cash plus sale
 * money and all squares go to him, and he pays the takeover interest of each mortgage in board order as far as his cash
 * allows (the rest becomes `interestDue`). Otherwise (§10.2; also one player plus a bank share,
 * e.g. after a removal) cash is split equally among the
 * player creditors (rounded down, the remainder goes to the bank), buildings return to the supply
 * without payment, and mortgages and marks are cleared; the squares become free. Ends the game
 * if fewer than 2 players are alive.
 */
export function transferBankruptcy(
  input: GameState,
  board: BoardDefinition,
  debtorId: PlayerId,
  creditorIds: PlayerId[],
  bankShare: boolean,
  events: GameEvent[],
): GameState {
  // Safeguard: an offer involving the bankrupt player lapses first.
  const open = input.trade;
  const state =
    open !== null && (open.fromId === debtorId || open.toId === debtorId)
      ? lapseTrade(input, "bankrupt", events)
      : input;
  const cash = state.money[debtorId] ?? 0;
  const money = { ...state.money, [debtorId]: 0 };
  const heir = creditorIds.length === 1 && !bankShare ? creditorIds[0]! : null;
  const owned = new Set(
    Object.entries(state.owners)
      .filter(([, owner]) => owner === debtorId)
      .map(([squareId]) => squareId),
  );
  const owners: Record<string, PlayerId> = {};
  for (const [squareId, owner] of Object.entries(state.owners)) {
    if (owner !== debtorId) owners[squareId] = owner;
    else if (heir !== null) owners[squareId] = heir;
  }
  const buildings: Record<string, number> = {};
  let sale = 0;
  const saleEvents: GameEvent[] = [];
  for (const [squareId, level] of Object.entries(state.buildings)) {
    if (!owned.has(squareId)) {
      buildings[squareId] = level;
      continue;
    }
    if (heir === null) continue;
    const refund = level * (propertyTerms(board, state, squareId)?.sell ?? 0);
    sale += refund;
    saleEvents.push({
      type: "buildingSold",
      playerId: debtorId,
      square: board.squares.findIndex((q) => q.id === squareId),
      from: level,
      level: 0,
      refund,
    });
  }
  let mortgaged = state.mortgaged.filter((id) => !owned.has(id));
  let interestDue = state.interestDue.filter((id) => !owned.has(id));
  const interestEvents: GameEvent[] = [];
  let passed: number;
  if (heir !== null) {
    events.push(...saleEvents);
    passed = cash + sale;
    money[heir] = (money[heir] ?? 0) + passed;
    const taken = board.squares.filter((q) => owned.has(q.id) && state.mortgaged.includes(q.id));
    mortgaged = [...mortgaged, ...taken.map((q) => q.id)];
    const fresh = { ...state, interestDue: [] as string[] };
    for (const q of taken) {
      const t = propertyTerms(board, fresh, q.id);
      const interest = t ? t.redeem - t.mortgage : 0;
      const square = board.squares.indexOf(q);
      if (interest > 0 && (money[heir] ?? 0) >= interest) {
        money[heir] = (money[heir] ?? 0) - interest;
        interestEvents.push({
          type: "mortgageInterestPaid",
          playerId: heir,
          square,
          amount: interest,
        });
      } else {
        interestDue = [...interestDue, q.id];
        interestEvents.push({ type: "mortgageInterestDeferred", playerId: heir, square });
      }
    }
  } else {
    const share = creditorIds.length > 0 ? Math.floor(cash / creditorIds.length) : 0;
    for (const id of creditorIds) money[id] = (money[id] ?? 0) + share;
    passed = share * creditorIds.length;
  }
  events.push({
    type: "bankrupt",
    playerId: debtorId,
    creditorIds: [...creditorIds],
    heirId: heir,
    money: passed,
    buildingSale: sale,
    toBank: heir !== null ? 0 : cash - passed,
  });
  events.push(...interestEvents);
  const next: GameState = releaseJailCards(
    {
      ...state,
      money,
      owners,
      buildings,
      mortgaged,
      interestDue,
      jail: omit(state.jail, debtorId),
      bankruptPlayerIds: [...state.bankruptPlayerIds, debtorId],
    },
    debtorId,
    heir,
  );
  const alive = alivePlayers(next);
  if (alive.length < 2) {
    events.push({ type: "gameEnded", winnerIds: alive });
    return {
      ...next,
      winnerIds: alive,
      trade: null,
      auction: null,
      auctionQueue: [],
      debts: [],
      resume: null,
      turnPhase: "end",
    };
  }
  if (heir !== null) return next;
  // The freed squares are auctioned one after another in board order (§10.2, §8.3).
  const freed = board.squares.flatMap((q, index) =>
    isOwnable(q) && owned.has(q.id) ? [index] : [],
  );
  return { ...next, auctionQueue: [...next.auctionQueue, ...freed] };
}

/** `transferBankruptcy`, then the next player's turn begins if the debtor was active. */
export function bankruptAndPass(
  state: GameState,
  board: BoardDefinition,
  debtorId: PlayerId,
  creditorIds: PlayerId[],
  bankShare: boolean,
  events: GameEvent[],
): GameState {
  const next = transferBankruptcy(state, board, debtorId, creditorIds, bankShare, events);
  if (next.winnerIds.length > 0) return next;
  return debtorId === next.activePlayerId ? nextTurn(next, events) : next;
}
