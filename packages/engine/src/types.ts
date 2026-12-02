export type PlayerId = string;
export type BoardId = string;
/** Index of a square on the board, `0` is the start square. */
export type SquareIndex = number;
export type DeckId = string;
export type CardId = string;

/** Injected source of randomness. The engine never draws randomness on its own. */
export interface Rng {
  /** Uniform integer in `[0, maxExclusive)`. */
  int(maxExclusive: number): number;
}

/**
 * RuleConfig pattern: every rule variant is one typed field here with a default in
 * `rules/defaults.ts`. The lobby choice is stored in the room settings and copied into
 * `GameState.rules` at game start. There is no variant yet; the first field comes with the first
 * decided rule.
 */
export interface RuleConfig {}

/** `roll`: the active player has to roll; `end`: the roll is done, the turn can be ended. */
export type TurnPhase = "roll" | "end";

export interface RollRecord {
  /** Running number of the roll, never reset. */
  seq: number;
  playerId: PlayerId;
  dice: [number, number];
  total: number;
  from: SquareIndex;
  to: SquareIndex;
}

/** Hidden state. Never leaves the server. */
export interface SecretState {
  /** Draw piles per deck, `[0]` is the top card. */
  decks: Record<DeckId, CardId[]>;
}

export interface GameState {
  boardId: BoardId;
  rules: RuleConfig;
  /** Seat order; turns follow this order. */
  playerOrder: PlayerId[];
  activePlayerId: PlayerId;
  turnPhase: TurnPhase;
  /** Turn counter, starts at 1. */
  turn: number;
  positions: Record<PlayerId, SquareIndex>;
  lastRoll: RollRecord | null;
  rollSeq: number;
  winnerIds: PlayerId[];
  removedPlayerIds: PlayerId[];
  secret: SecretState;
  stateVersion: number;
}

export type Action = { type: "rollDice" } | { type: "endTurn" };

/** Actions only the host can trigger. */
export type HostAction =
  { type: "skipTurn"; turn: number } | { type: "removePlayer"; playerId: PlayerId };

export type ActionErrorCode =
  | "NOT_YOUR_TURN"
  | "WRONG_PHASE"
  | "GAME_OVER"
  | "UNKNOWN_ACTION"
  | "UNKNOWN_BOARD"
  | "STALE_TURN"
  | "UNKNOWN_PLAYER"
  | "PLAYER_REMOVED";

export type SetupErrorCode = "INVALID_BOARD" | "INVALID_PLAYERS" | "INVALID_RULES";

export type StoredStateErrorCode = "STATE_UNSUPPORTED";

export type GameEvent =
  | { type: "gameStarted"; firstPlayerId: PlayerId }
  | { type: "turnStarted"; playerId: PlayerId; turn: number }
  | {
      type: "diceRolled";
      playerId: PlayerId;
      dice: [number, number];
      total: number;
      from: SquareIndex;
      to: SquareIndex;
    }
  | { type: "turnEnded"; playerId: PlayerId; turn: number }
  | { type: "turnSkipped"; playerId: PlayerId; turn: number }
  | { type: "playerRemoved"; playerId: PlayerId }
  | { type: "gameEnded"; winnerIds: PlayerId[] };

export type ActionResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; code: ActionErrorCode };

export type SetupResult =
  { ok: true; state: GameState; events: GameEvent[] } | { ok: false; code: SetupErrorCode };

/** What one player may see. Built by `viewFor`; contains no secret state. */
export interface GameView {
  boardId: BoardId;
  playerOrder: PlayerId[];
  activePlayerId: PlayerId;
  turnPhase: TurnPhase;
  turn: number;
  positions: Record<PlayerId, SquareIndex>;
  lastRoll: RollRecord | null;
  winnerIds: PlayerId[];
  removedPlayerIds: PlayerId[];
  deckCounts: Record<DeckId, number>;
  /** What the viewer may do right now, so the client works out no rules. */
  allowed: { rollDice: boolean; endTurn: boolean };
}
