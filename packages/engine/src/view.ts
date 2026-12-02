import type { GameState, GameView, PlayerId } from "./types.js";

/** The only way state leaves the engine: a field-by-field copy, never `secret` or `stateVersion`. */
export function viewFor(state: GameState, playerId: PlayerId): GameView {
  const deckCounts: Record<string, number> = {};
  for (const [id, cards] of Object.entries(state.secret.decks)) deckCounts[id] = cards.length;
  const canAct =
    state.winnerIds.length === 0 &&
    playerId === state.activePlayerId &&
    !state.removedPlayerIds.includes(playerId);
  return {
    boardId: state.boardId,
    playerOrder: [...state.playerOrder],
    activePlayerId: state.activePlayerId,
    turnPhase: state.turnPhase,
    turn: state.turn,
    positions: { ...state.positions },
    lastRoll: state.lastRoll
      ? { ...state.lastRoll, dice: [state.lastRoll.dice[0], state.lastRoll.dice[1]] }
      : null,
    winnerIds: [...state.winnerIds],
    removedPlayerIds: [...state.removedPlayerIds],
    deckCounts,
    allowed: {
      rollDice: canAct && state.turnPhase === "roll",
      endTurn: canAct && state.turnPhase === "end",
    },
  };
}
