// Test helper (not in the build): builds a GameState on testbrett.
import { testbrettDecks } from "./boards/testbrett.cards.js";
import { defaultRules } from "./rules/defaults.js";
import { STATE_VERSION } from "./state-version.js";
import type { GameState, PlayerId, SquareIndex, TurnPhase } from "./types.js";

export interface StateSpec {
  players?: PlayerId[];
  active?: PlayerId;
  turnPhase?: TurnPhase;
  turn?: number;
  positions?: Record<PlayerId, SquareIndex>;
  removed?: PlayerId[];
  winners?: PlayerId[];
  rollSeq?: number;
}

export function makeState(spec: StateSpec = {}): GameState {
  const players = spec.players ?? ["p1", "p2", "p3"];
  const positions: Record<PlayerId, SquareIndex> = {};
  for (const id of players) positions[id] = spec.positions?.[id] ?? 0;
  return {
    boardId: "testbrett",
    rules: { ...defaultRules },
    playerOrder: [...players],
    activePlayerId: spec.active ?? players[0]!,
    turnPhase: spec.turnPhase ?? "roll",
    turn: spec.turn ?? 1,
    positions,
    lastRoll: null,
    rollSeq: spec.rollSeq ?? 0,
    winnerIds: spec.winners ?? [],
    removedPlayerIds: spec.removed ?? [],
    secret: {
      decks: Object.fromEntries(testbrettDecks.map((d) => [d.id, d.cards.map((c) => c.id)])),
    },
    stateVersion: STATE_VERSION,
  };
}
