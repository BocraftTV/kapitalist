import { startNextAuction } from "./auction.js";
import type { BoardDefinition } from "./board/types.js";
import { liquidationValue, debtTotal, normalizeCreditors } from "./debt.js";
import { transferBankruptcy } from "./economy.js";
import { moveAndResolve } from "./movement.js";
import { nextTurn } from "./turn.js";
import type { GameEvent, GameState, PlayerId, Rng } from "./types.js";

/**
 * The current debtor (`debts[0]`) goes bankrupt to the players among his creditors. His other
 * debts disappear. If he was the active player the next turn begins (§10.2); debts of other players
 * that are still open stay in the queue and the next player rolls afterwards. Does nothing if
 * there is no debt.
 */
export function bankruptCurrentDebtor(
  state: GameState,
  board: BoardDefinition,
  events: GameEvent[],
): GameState {
  const debt = state.debts[0];
  if (!debt) return state;
  const debtorId = debt.debtorId;
  const normalized = normalizeCreditors(state, debt.creditors);
  const bankShare = normalized.some((c) => c.playerId === null);
  const creditorIds = normalized.map((c) => c.playerId).filter((id): id is PlayerId => id !== null);
  const wasActive = debtorId === state.activePlayerId;
  let s = transferBankruptcy(state, board, debtorId, creditorIds, bankShare, events);
  const debts = s.debts.filter((d) => d.debtorId !== debtorId);
  if (s.winnerIds.length > 0)
    return { ...s, debts: [], resume: null, auction: null, auctionQueue: [] };
  s = { ...s, debts };
  if (!wasActive) return s;
  s = nextTurn({ ...s, resume: null }, events);
  return debts.length > 0 || s.auctionQueue.length > 0
    ? { ...s, resume: { type: "phase", phase: "roll" } }
    : s;
}

/**
 * Moves a debt flow forward. With open debts, the current one either bankrupts its debtor at once
 * (cash plus liquidation value is too low, §10.1) or puts the game into phase `debt`. Without
 * debts the queued auctions run one after another (§8.3); a running auction is left alone. After
 * them the stored `resume` is applied once and cleared.
 */
export function settle(
  state: GameState,
  board: BoardDefinition,
  events: GameEvent[],
  rng: Rng,
): GameState {
  let s = state;
  for (;;) {
    if (s.winnerIds.length > 0) return s;
    const debt = s.debts[0];
    if (debt) {
      const creditors = normalizeCreditors(s, debt.creditors);
      const total = debtTotal({ ...debt, creditors });
      const cash = s.money[debt.debtorId] ?? 0;
      if (cash + liquidationValue(s, board, debt.debtorId) < total) {
        s = bankruptCurrentDebtor(s, board, events);
        continue;
      }
      events.push({
        type: "debtStarted",
        playerId: debt.debtorId,
        creditors,
        reason: debt.reason,
      });
      return {
        ...s,
        debts: [{ ...debt, creditors }, ...s.debts.slice(1)],
        turnPhase: "debt",
      };
    }
    if (s.auction !== null) return s;
    if (s.auctionQueue.length > 0) {
      s = startNextAuction(s, board, events);
      continue;
    }
    const resume = s.resume;
    if (!resume) return s.turnPhase === "auction" ? { ...s, turnPhase: "end" } : s;
    s = { ...s, resume: null };
    if (resume.type === "phase") return { ...s, turnPhase: resume.phase };
    const playerId = s.activePlayerId;
    const from = s.positions[playerId] ?? 0;
    const to =
      (((from + resume.steps) % board.squares.length) + board.squares.length) %
      board.squares.length;
    const moved = moveAndResolve(s, board, playerId, resume.steps, events, rng);
    return moved.lastRoll?.playerId === playerId
      ? { ...moved, lastRoll: { ...moved.lastRoll, to } }
      : moved;
  }
}
