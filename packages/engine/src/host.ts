import { cancelAuction, passPlayer } from "./auction.js";
import { getBoard } from "./boards/registry.js";
import { alivePlayers, omit } from "./economy.js";
import { releaseJailCards } from "./cards.js";
import { bankruptCurrentDebtor, settle } from "./flow.js";
import { appendLog } from "./log.js";
import { lapseTrade } from "./trade.js";
import { nextTurn } from "./turn.js";
import type { ActionResult, GameEvent, GameState, HostAction, Rng } from "./types.js";

const fail = (code: Extract<ActionResult, { ok: false }>["code"]): ActionResult => ({
  ok: false,
  code,
});

/**
 * Applies a host action. Check order: `GAME_OVER` first, then the action's own checks.
 * The host is not a player here; the server decides who may call this.
 */
export function applyHostAction(state: GameState, action: HostAction, rng: Rng): ActionResult {
  const result = applyHostActionInner(state, action, rng);
  return result.ok ? { ...result, state: appendLog(result.state, result.events) } : result;
}

function applyHostActionInner(state: GameState, action: HostAction, rng: Rng): ActionResult {
  if (state.winnerIds.length > 0) return fail("GAME_OVER");
  switch (action.type) {
    case "skipTurn": {
      if (action.turn !== state.turn) return fail("STALE_TURN");
      const events: GameEvent[] = [];
      // An open offer only ends; the turn stays as it is.
      if (state.trade !== null)
        return { ok: true, state: lapseTrade(state, "skipped", events), events };
      if (state.turnPhase === "debt" && state.debts.length > 0) {
        const board = getBoard(state.boardId);
        if (!board) return fail("UNKNOWN_BOARD");
        const bankrupt = bankruptCurrentDebtor(state, board, events);
        return { ok: true, state: settle(bankrupt, board, events, rng), events };
      }
      if (state.turnPhase === "auction" && state.auction) {
        const board = getBoard(state.boardId);
        if (!board) return fail("UNKNOWN_BOARD");
        const passed = passPlayer(state, board, state.auction.bidderId, false, events);
        return { ok: true, state: settle(passed, board, events, rng), events };
      }
      if (state.turnPhase === "buy") {
        const square = state.positions[state.activePlayerId] ?? 0;
        events.push({ type: "offerLapsed", playerId: state.activePlayerId, square });
      }
      events.push({ type: "turnSkipped", playerId: state.activePlayerId, turn: state.turn });
      return { ok: true, state: nextTurn(state, events), events };
    }
    case "removePlayer": {
      const id = action.playerId;
      const pending = state.trade;
      if (!state.playerOrder.includes(id)) return fail("UNKNOWN_PLAYER");
      if (state.removedPlayerIds.includes(id) || state.bankruptPlayerIds.includes(id))
        return fail("PLAYER_REMOVED");
      const events: GameEvent[] = [];
      // An offer that involves him lapses first; any other offer stays open.
      const base =
        pending !== null && (pending.fromId === id || pending.toId === id)
          ? lapseTrade(state, "removed", events)
          : state;
      if (id === state.activePlayerId && state.turnPhase === "buy") {
        const square = state.positions[id] ?? 0;
        events.push({ type: "offerLapsed", playerId: id, square });
      }
      events.push({ type: "playerRemoved", playerId: id });
      // The money goes to the bank and the properties become free.
      const owners: Record<string, string> = {};
      for (const [squareId, owner] of Object.entries(base.owners))
        if (owner !== id) owners[squareId] = owner;
      const strip = (record: Record<string, number>) =>
        Object.fromEntries(
          Object.entries(record).filter(([squareId]) => owners[squareId] !== undefined),
        );
      const removed: GameState = releaseJailCards(
        {
          ...base,
          money: { ...base.money, [id]: 0 },
          owners,
          buildings: strip(base.buildings),
          mortgaged: base.mortgaged.filter((squareId) => owners[squareId] !== undefined),
          interestDue: base.interestDue.filter((squareId) => owners[squareId] !== undefined),
          // His debts disappear; where he is a creditor his share goes to the bank.
          debts: base.debts
            .filter((d) => d.debtorId !== id)
            .map((d) => ({
              ...d,
              creditors: d.creditors.map((c) => (c.playerId === id ? { ...c, playerId: null } : c)),
            })),
          jail: omit(base.jail, id),
          removedPlayerIds: [...base.removedPlayerIds, id],
        },
        id,
        null,
      );
      const alive = alivePlayers(removed);
      if (alive.length < 2) {
        events.push({ type: "gameEnded", winnerIds: alive });
        return {
          ok: true,
          state: {
            ...removed,
            winnerIds: alive,
            trade: null,
            auction: null,
            auctionQueue: [],
            debts: [],
            resume: null,
            turnPhase: "end",
          },
          events,
        };
      }
      const board = getBoard(base.boardId);
      if (!board) return fail("UNKNOWN_BOARD");
      let s = removed;
      // §8.3, §11: the high bidder leaving cancels the auction; any other bidder counts as passed.
      const auction = s.auction;
      if (auction) {
        if (auction.highBidderId === id) {
          s = cancelAuction(s, events);
        } else if (!auction.passedIds.includes(id)) {
          s = passPlayer(s, board, id, false, events);
        }
      }
      const open =
        s.debts.length > 0 ||
        s.auction !== null ||
        s.auctionQueue.length > 0 ||
        s.turnPhase === "auction" ||
        s.turnPhase === "debt";
      const tradeOpen = s.trade !== null;
      if (id === base.activePlayerId) {
        const phase = s.turnPhase;
        const next = nextTurn({ ...s, resume: null }, events);
        // A running auction or debt goes on; the next player rolls afterwards.
        const resumed: GameState =
          open || tradeOpen
            ? { ...next, turnPhase: phase, resume: { type: "phase", phase: "roll" } }
            : next;
        // An open offer keeps the phase; settling waits until it closes.
        return {
          ok: true,
          state: open && !tradeOpen ? settle(resumed, board, events, rng) : resumed,
          events,
        };
      }
      if (open && !tradeOpen) return { ok: true, state: settle(s, board, events, rng), events };
      return { ok: true, state: s, events };
    }
    default:
      return fail("UNKNOWN_ACTION");
  }
}
