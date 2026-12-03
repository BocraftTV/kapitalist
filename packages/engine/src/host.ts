import { getBoard } from "./board-data.js";
import { alivePlayers, omit } from "./economy.js";
import { releaseJailCards } from "./cards.js";
import { bankruptCurrentDebtor, settle } from "./flow.js";
import { appendLog } from "./log.js";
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

function applyHostActionInner(state: GameState, action: HostAction, _rng: Rng): ActionResult {
  if (state.winnerIds.length > 0) return fail("GAME_OVER");
  switch (action.type) {
    case "skipTurn": {
      if (action.turn !== state.turn) return fail("STALE_TURN");
      const events: GameEvent[] = [];
      if (state.turnPhase === "debt" && state.debts.length > 0) {
        const board = getBoard(state.boardId);
        if (!board) return fail("UNKNOWN_BOARD");
        const bankrupt = bankruptCurrentDebtor(state, board, events);
        return { ok: true, state: settle(bankrupt, board, events), events };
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
      if (!state.playerOrder.includes(id)) return fail("UNKNOWN_PLAYER");
      if (state.removedPlayerIds.includes(id) || state.bankruptPlayerIds.includes(id))
        return fail("PLAYER_REMOVED");
      const events: GameEvent[] = [{ type: "playerRemoved", playerId: id }];
      // The money goes to the bank and the properties become free.
      const owners: Record<string, string> = {};
      for (const [squareId, owner] of Object.entries(state.owners))
        if (owner !== id) owners[squareId] = owner;
      const strip = (record: Record<string, number>) =>
        Object.fromEntries(
          Object.entries(record).filter(([squareId]) => owners[squareId] !== undefined),
        );
      const removed: GameState = releaseJailCards(
        {
          ...state,
          money: { ...state.money, [id]: 0 },
          owners,
          buildings: strip(state.buildings),
          mortgaged: state.mortgaged.filter((squareId) => owners[squareId] !== undefined),
          interestDue: state.interestDue.filter((squareId) => owners[squareId] !== undefined),
          // His debts disappear; where he is a creditor his share goes to the bank.
          debts: state.debts
            .filter((d) => d.debtorId !== id)
            .map((d) => ({
              ...d,
              creditors: d.creditors.map((c) => (c.playerId === id ? { ...c, playerId: null } : c)),
            })),
          jail: omit(state.jail, id),
          removedPlayerIds: [...state.removedPlayerIds, id],
        },
        id,
        null,
      );
      const alive = alivePlayers(removed);
      if (alive.length < 2) {
        events.push({ type: "gameEnded", winnerIds: alive });
        return { ok: true, state: { ...removed, winnerIds: alive }, events };
      }
      const board = getBoard(state.boardId);
      if (!board) return fail("UNKNOWN_BOARD");
      if (id === state.activePlayerId) {
        const next = nextTurn({ ...removed, resume: null }, events);
        const open = removed.debts.length > 0;
        const resumed: GameState = open
          ? { ...next, resume: { type: "phase", phase: "roll" } }
          : next;
        return { ok: true, state: open ? settle(resumed, board, events) : resumed, events };
      }
      if (state.turnPhase === "debt")
        return { ok: true, state: settle(removed, board, events), events };
      return { ok: true, state: removed, events };
    }
    default:
      return fail("UNKNOWN_ACTION");
  }
}
