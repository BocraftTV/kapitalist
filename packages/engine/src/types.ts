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

/**
 * `roll`: the active player has to roll (or pay the jail fee); `buy`: a purchase offer is open;
 * `end`: the turn can only be ended.
 */
export type TurnPhase = "roll" | "buy" | "end";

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
  bankruptPlayerIds: PlayerId[];
  /** Integer balances in K$, never negative. */
  money: Record<PlayerId, number>;
  /** Property square ID to owner; free squares have no key. */
  owners: Record<string, PlayerId>;
  /** Key present = in jail; value = failed attempts (0..2). */
  jail: Record<PlayerId, number>;
  /** Doubles in a row this turn that granted an extra roll (0..2). */
  doublesInTurn: number;
  secret: SecretState;
  stateVersion: number;
}

export type Action =
  | { type: "rollDice" }
  | { type: "endTurn" }
  | { type: "buyProperty" }
  | { type: "declineProperty" }
  | { type: "payJailFee" };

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
  | "PLAYER_REMOVED"
  | "NOT_ENOUGH_MONEY";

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
  | { type: "passedStart"; playerId: PlayerId; amount: number }
  | { type: "propertyOffered"; playerId: PlayerId; square: SquareIndex; price: number }
  | { type: "propertyBought"; playerId: PlayerId; square: SquareIndex; price: number }
  | { type: "propertyDeclined"; playerId: PlayerId; square: SquareIndex }
  | { type: "offerLapsed"; playerId: PlayerId; square: SquareIndex }
  | {
      type: "rentPaid";
      playerId: PlayerId;
      ownerId: PlayerId;
      square: SquareIndex;
      amount: number;
    }
  | { type: "sentToJail"; playerId: PlayerId; reason: "square" | "doubles" }
  | { type: "jailFeePaid"; playerId: PlayerId; amount: number; forced: boolean }
  | { type: "jailEscaped"; playerId: PlayerId }
  | { type: "jailRollFailed"; playerId: PlayerId; attempts: number }
  | { type: "bankrupt"; playerId: PlayerId; creditorId: PlayerId | null; money: number }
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
  bankruptPlayerIds: PlayerId[];
  money: Record<PlayerId, number>;
  owners: Record<string, PlayerId>;
  jail: Record<PlayerId, number>;
  doublesInTurn: number;
  /** Square index of the active player's open offer (phase `buy`), else null. */
  offerSquare: SquareIndex | null;
  /** Jail fee in K$, so the client shows the amount without knowing rules. */
  jailFee: number;
  deckCounts: Record<DeckId, number>;
  /** What the viewer may do right now, so the client works out no rules. */
  allowed: {
    rollDice: boolean;
    endTurn: boolean;
    buyProperty: boolean;
    declineProperty: boolean;
    payJailFee: boolean;
  };
}
