import type { BoardDefinition } from "./board/types.js";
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
 * Settles the assets of a bankrupt player and marks him bankrupt; does not change the turn. No
 * creditor means the bank, one creditor receives everything; several creditors split the cash
 * equally (rounded down, the remainder goes to the bank) and the squares become free. Ends the
 * game if fewer than 2 players are alive.
 */
export function transferBankruptcy(
  state: GameState,
  _board: BoardDefinition,
  debtorId: PlayerId,
  creditorIds: PlayerId[],
  events: GameEvent[],
): GameState {
  const cash = state.money[debtorId] ?? 0;
  const money = { ...state.money, [debtorId]: 0 };
  const heir = creditorIds.length === 1 ? creditorIds[0]! : null;
  const owners: Record<string, PlayerId> = {};
  for (const [squareId, owner] of Object.entries(state.owners)) {
    if (owner !== debtorId) owners[squareId] = owner;
    else if (heir !== null) owners[squareId] = heir;
  }
  const share = creditorIds.length > 0 ? Math.floor(cash / creditorIds.length) : 0;
  for (const id of creditorIds) money[id] = (money[id] ?? 0) + share;
  const passed = share * creditorIds.length;
  events.push({
    type: "bankrupt",
    playerId: debtorId,
    creditorIds: [...creditorIds],
    money: passed,
    buildingSale: 0,
    toBank: cash - passed,
  });
  const next: GameState = {
    ...state,
    money,
    owners,
    jail: omit(state.jail, debtorId),
    bankruptPlayerIds: [...state.bankruptPlayerIds, debtorId],
  };
  const alive = alivePlayers(next);
  if (alive.length < 2) {
    events.push({ type: "gameEnded", winnerIds: alive });
    return { ...next, winnerIds: alive };
  }
  return next;
}

/** `transferBankruptcy`, then the next player's turn begins if the debtor was active. */
export function bankruptAndPass(
  state: GameState,
  board: BoardDefinition,
  debtorId: PlayerId,
  creditorIds: PlayerId[],
  events: GameEvent[],
): GameState {
  const next = transferBankruptcy(state, board, debtorId, creditorIds, events);
  if (next.winnerIds.length > 0) return next;
  return debtorId === next.activePlayerId ? nextTurn(next, events) : next;
}
