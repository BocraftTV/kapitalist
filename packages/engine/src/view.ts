import { getBoard } from "./board-data.js";
import { alivePlayers } from "./economy.js";
import { JAIL_FEE } from "./rules/constants.js";
import type { GameState, GameView, PlayerId } from "./types.js";

/** The only way state leaves the engine: a field-by-field copy, never `secret` or `stateVersion`. */
export function viewFor(state: GameState, playerId: PlayerId): GameView {
  const deckCounts: Record<string, number> = {};
  for (const [id, cards] of Object.entries(state.secret.decks)) deckCounts[id] = cards.length;
  const canAct =
    state.winnerIds.length === 0 &&
    playerId === state.activePlayerId &&
    alivePlayers(state).includes(playerId);
  const phase = state.turnPhase;
  const offerSquare = phase === "buy" ? (state.positions[state.activePlayerId] ?? 0) : null;
  const offered = offerSquare === null ? undefined : getBoard(state.boardId)?.squares[offerSquare];
  const price = offered?.kind === "property" ? offered.price : Infinity;
  return {
    boardId: state.boardId,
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
    offerSquare,
    jailFee: JAIL_FEE,
    deckCounts,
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
    },
  };
}
