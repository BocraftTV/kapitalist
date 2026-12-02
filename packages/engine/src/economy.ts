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
 * Rent for the property on `squareIndex` with its current owner: the base rent, doubled if the
 * owner holds every property square of the group. 0 for free squares and non-properties.
 */
export function rentFor(board: BoardDefinition, state: GameState, squareIndex: number): number {
  const square = board.squares[squareIndex];
  if (!square || square.kind !== "property") return 0;
  const owner = state.owners[square.id];
  if (owner === undefined) return 0;
  const complete = board.squares.every(
    (s) => s.kind !== "property" || s.groupId !== square.groupId || state.owners[s.id] === owner,
  );
  return complete ? square.rent * 2 : square.rent;
}

/**
 * Declares `debtorId` bankrupt. A creditor player receives all money and properties; the bank
 * (`null`) receives the money and the properties become free. Ends the game if fewer than 2 players
 * are alive, otherwise passes the turn on if the debtor was active.
 */
export function declareBankruptcy(
  state: GameState,
  debtorId: PlayerId,
  creditorId: PlayerId | null,
  events: GameEvent[],
): GameState {
  const amount = state.money[debtorId] ?? 0;
  const money = { ...state.money, [debtorId]: 0 };
  const owners: Record<string, PlayerId> = {};
  for (const [squareId, owner] of Object.entries(state.owners)) {
    if (owner !== debtorId) owners[squareId] = owner;
    else if (creditorId !== null) owners[squareId] = creditorId;
  }
  if (creditorId !== null) money[creditorId] = (money[creditorId] ?? 0) + amount;
  events.push({ type: "bankrupt", playerId: debtorId, creditorId, money: amount });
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
  return debtorId === next.activePlayerId ? nextTurn(next, events) : next;
}
