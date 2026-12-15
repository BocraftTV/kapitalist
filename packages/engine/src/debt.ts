import { getBoard } from "./boards/registry.js";
import type { BoardDefinition } from "./board/types.js";
import { alivePlayers } from "./economy.js";
import { bankruptCurrentDebtor, settle } from "./flow.js";
import { paysIntoPot } from "./pot.js";
import { propertyTerms } from "./terms.js";
import type {
  ActionResult,
  Creditor,
  Debt,
  GameEvent,
  GameState,
  PlayerId,
  Resume,
  Rng,
} from "./types.js";

/** Sum of all shares of a debt. */
export function debtTotal(debt: Debt): number {
  return debt.creditors.reduce((sum, c) => sum + c.amount, 0);
}

/**
 * Creditors that are no longer in the game (removed or bankrupt) are replaced by the bank, so
 * their share is simply not paid out.
 */
export function normalizeCreditors(state: GameState, creditors: Creditor[]): Creditor[] {
  const alive = alivePlayers(state);
  return creditors.map((c) =>
    c.playerId !== null && !alive.includes(c.playerId) ? { playerId: null, amount: c.amount } : c,
  );
}

/**
 * What the player could raise by selling every building at the sale price and mortgaging every
 * unmortgaged square (mortgaged squares add nothing).
 */
export function liquidationValue(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
): number {
  let value = 0;
  for (const [squareId, owner] of Object.entries(state.owners)) {
    if (owner !== playerId) continue;
    const terms = propertyTerms(board, state, squareId);
    if (!terms) continue;
    value += (state.buildings[squareId] ?? 0) * terms.sell;
    if (!state.mortgaged.includes(squareId)) value += terms.mortgage;
  }
  return value;
}

/** Moves the amounts of a debt from the debtor to its player creditors (the bank keeps its share, or the pot gets it for tax and jail fee with the variant). */
function pay(state: GameState, debt: Debt): GameState {
  const money = { ...state.money };
  money[debt.debtorId] = (money[debt.debtorId] ?? 0) - debtTotal(debt);
  let toPot = 0;
  for (const c of debt.creditors) {
    if (c.playerId !== null) money[c.playerId] = (money[c.playerId] ?? 0) + c.amount;
    else toPot += c.amount;
  }
  if (!paysIntoPot(state, debt.reason)) return { ...state, money };
  return { ...state, money, pot: state.pot + toPot };
}

/**
 * Charges debts (R14-R16). A debt the debtor can pay in cash is paid now; `paidEvent` gives its
 * payment event (none if omitted). The rest wait in the queue behind the current ones. Then the
 * flow is settled: the current debt is checked for instant bankruptcy or the phase becomes
 * `debt`; with no open debt `resume` is applied.
 */
export function charge(
  state: GameState,
  board: BoardDefinition,
  debts: Debt[],
  resume: Resume,
  events: GameEvent[],
  rng: Rng,
  paidEvent?: (debt: Debt) => GameEvent | null,
): GameState {
  let s: GameState = state;
  const queued: Debt[] = [];
  for (const raw of debts) {
    const debt = { ...raw, creditors: normalizeCreditors(s, raw.creditors) };
    if ((s.money[debt.debtorId] ?? 0) >= debtTotal(debt)) {
      s = pay(s, debt);
      const event = paidEvent?.(debt);
      if (event) events.push(event);
    } else queued.push(debt);
  }
  return settle({ ...s, debts: [...s.debts, ...queued], resume }, board, events, rng);
}

/** Pays the current debt in full to all its creditors. */
export function payDebt(state: GameState, playerId: PlayerId, rng: Rng): ActionResult {
  const debt = state.debts[0];
  if (state.turnPhase !== "debt" || !debt) return { ok: false, code: "WRONG_PHASE" };
  if (debt.debtorId !== playerId) return { ok: false, code: "NOT_YOUR_TURN" };
  const board = getBoard(state.boardId);
  if (!board) return { ok: false, code: "UNKNOWN_BOARD" };
  const creditors = normalizeCreditors(state, debt.creditors);
  const paying = { ...debt, creditors };
  if ((state.money[playerId] ?? 0) < debtTotal(paying))
    return { ok: false, code: "NOT_ENOUGH_MONEY" };
  const events: GameEvent[] = [
    { type: "debtPaid", playerId, creditors, toPot: paysIntoPot(state, debt.reason) },
  ];
  const paid = pay({ ...state, debts: state.debts.slice(1) }, paying);
  return { ok: true, state: settle(paid, board, events, rng), events };
}

/** The current debtor gives up and goes bankrupt to his creditors. */
export function declareBankruptcyAction(
  state: GameState,
  playerId: PlayerId,
  rng: Rng,
): ActionResult {
  const debt = state.debts[0];
  if (state.turnPhase !== "debt" || !debt) return { ok: false, code: "WRONG_PHASE" };
  if (debt.debtorId !== playerId) return { ok: false, code: "NOT_YOUR_TURN" };
  const board = getBoard(state.boardId);
  if (!board) return { ok: false, code: "UNKNOWN_BOARD" };
  const events: GameEvent[] = [];
  const bankrupt = bankruptCurrentDebtor(state, board, events);
  return { ok: true, state: settle(bankrupt, board, events, rng), events };
}

/** What the viewer may do about debts right now. */
export function debtOptions(
  state: GameState,
  viewerId: PlayerId,
): { payDebt: boolean; declareBankruptcy: boolean } {
  const debt = state.debts[0];
  const mine =
    state.winnerIds.length === 0 &&
    state.turnPhase === "debt" &&
    debt !== undefined &&
    debt.debtorId === viewerId;
  if (!mine) return { payDebt: false, declareBankruptcy: false };
  return {
    payDebt: (state.money[viewerId] ?? 0) >= debtTotal(debt),
    declareBankruptcy: true,
  };
}
