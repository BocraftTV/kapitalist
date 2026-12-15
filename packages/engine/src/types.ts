import type { CardEffect } from "./cards/types.js";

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
 * `GameState.rules` at game start. Fields so far: `pot`.
 */
export interface RuleConfig {
  /** Variant "Topf" (rules.md 5.1): taxes and the jail fee go into a pot paid out on a blank square. */
  pot: boolean;
}

/**
 * `roll`: the active player has to roll (or pay the jail fee); `buy`: a purchase offer is open;
 * `end`: the turn can only be ended; `debt`: the current debtor (`debts[0]`) has to settle;
 * `auction`: `auction.bidderId` has to bid or pass; `trade`: an offer is open and `trade.toId` has to
 * answer (the proposer may withdraw).
 */
export type TurnPhase = "roll" | "buy" | "end" | "debt" | "auction" | "trade";

/** What one side of a trade gives; Freibriefe are traded by count. */
export interface TradeSide {
  money: number;
  squares: string[];
  jailCards: number;
}

/** An open trade offer (phase `trade`). */
export interface Trade {
  id: number;
  /** Proposer. */
  fromId: PlayerId;
  /** Recipient. */
  toId: PlayerId;
  /** Proposer to recipient. */
  offer: TradeSide;
  /** Recipient to proposer. */
  request: TradeSide;
  /** Phase restored when the offer closes. */
  resumePhase: "roll" | "end" | "debt";
}

/** A running auction. `highBid` 0 means no bid yet. */
export interface Auction {
  square: SquareIndex;
  highBid: number;
  highBidderId: PlayerId | null;
  /** The player who has to bid or pass now. */
  bidderId: PlayerId;
  passedIds: PlayerId[];
}

export type DebtReason = "rent" | "jailFee" | "card" | "tax";

/** One share of a debt. `playerId: null` is the bank. */
export interface Creditor {
  playerId: PlayerId | null;
  amount: number;
}

export interface Debt {
  debtorId: PlayerId;
  creditors: Creditor[];
  reason: DebtReason;
}

/** What the active player's turn does once all debts are settled. */
export type Resume = { type: "phase"; phase: "roll" | "end" } | { type: "move"; steps: number };

export interface LogEntry {
  /** Running number, strictly increasing, never reset. */
  seq: number;
  event: GameEvent;
}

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
  /** Discard piles per deck, `[0]` is the oldest card. */
  discards: Record<DeckId, CardId[]>;
}

export interface GameState {
  boardId: BoardId;
  rules: RuleConfig;
  /** K$ in the pot (variant "Topf"); always 0 without the variant. */
  pot: number;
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
  /** Property square ID to building level (1..4 houses, 5 hotel); no key = 0. */
  buildings: Record<string, number>;
  /** Property square IDs that are mortgaged. */
  mortgaged: string[];
  /** Mortgaged square IDs whose takeover interest is still open. */
  interestDue: string[];
  /** Open debts, `[0]` is the current one. Non-empty only in phase `debt`. */
  debts: Debt[];
  /** What the active player's turn does after all debts; null outside a debt flow. */
  resume: Resume | null;
  /** The running auction, if any (phase `auction`). */
  auction: Auction | null;
  /** Squares waiting for an auction after a bankruptcy, in board order. */
  auctionQueue: SquareIndex[];
  /** The open trade offer, if any (phase `trade`). */
  trade: Trade | null;
  /** Highest trade id handed out so far. */
  tradeSeq: number;
  /** Held Freibrief cards per player (only players with at least one have a key). */
  jailCards: Record<PlayerId, CardId[]>;
  /** The last `EVENT_LOG_SIZE` events. */
  log: LogEntry[];
  /** Highest `seq` handed out so far. */
  logSeq: number;
  secret: SecretState;
  stateVersion: number;
}

export type Action =
  | { type: "rollDice" }
  | { type: "endTurn" }
  | { type: "buyProperty" }
  | { type: "declineProperty" }
  | { type: "payJailFee" }
  | { type: "build"; squareId: string }
  | { type: "sellBuilding"; squareId: string }
  | { type: "mortgage"; squareId: string }
  | { type: "redeem"; squareId: string }
  | { type: "payDebt" }
  | { type: "declareBankruptcy" }
  | { type: "bid"; amount: number }
  | { type: "passAuction" }
  | { type: "useJailCard" }
  | { type: "proposeTrade"; partnerId: PlayerId; offer: TradeSide; request: TradeSide }
  | { type: "acceptTrade"; tradeId: number }
  | { type: "declineTrade"; tradeId: number }
  | { type: "withdrawTrade" };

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
  | "NOT_ENOUGH_MONEY"
  | "UNKNOWN_SQUARE"
  | "NOT_OWNER"
  | "GROUP_INCOMPLETE"
  | "GROUP_MORTGAGED"
  | "UNEVEN_BUILDING"
  | "MAX_LEVEL"
  | "NO_SUPPLY"
  | "NO_BUILDING"
  | "HAS_BUILDINGS"
  | "ALREADY_MORTGAGED"
  | "NOT_MORTGAGED"
  | "BID_TOO_LOW"
  | "NO_JAIL_CARD"
  | "TRADE_PENDING"
  | "INVALID_PARTNER"
  | "INVALID_TRADE"
  | "EMPTY_TRADE"
  | "STALE_TRADE";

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
  | { type: "sentToJail"; playerId: PlayerId; reason: "square" | "doubles" | "card" }
  | { type: "jailFeePaid"; playerId: PlayerId; amount: number; forced: boolean; toPot: boolean }
  | { type: "jailEscaped"; playerId: PlayerId }
  | { type: "jailRollFailed"; playerId: PlayerId; attempts: number }
  | {
      type: "bankrupt";
      playerId: PlayerId;
      creditorIds: PlayerId[];
      heirId: PlayerId | null;
      /** Passed on to players. */
      money: number;
      /** Paid by the bank for sold buildings. */
      buildingSale: number;
      /** Cash that went to the bank. */
      toBank: number;
    }
  | {
      type: "buildingBought";
      playerId: PlayerId;
      square: SquareIndex;
      level: number;
      cost: number;
    }
  | {
      type: "buildingSold";
      playerId: PlayerId;
      square: SquareIndex;
      /** Level before the sale (1-5). */
      from: number;
      /** Level after the sale (0-4). */
      level: number;
      refund: number;
    }
  | { type: "mortgageTaken"; playerId: PlayerId; square: SquareIndex; amount: number }
  | { type: "mortgageRedeemed"; playerId: PlayerId; square: SquareIndex; amount: number }
  | { type: "mortgageInterestPaid"; playerId: PlayerId; square: SquareIndex; amount: number }
  | { type: "mortgageInterestDeferred"; playerId: PlayerId; square: SquareIndex }
  | { type: "taxPaid"; playerId: PlayerId; square: SquareIndex; amount: number; toPot: boolean }
  | { type: "potWon"; playerId: PlayerId; square: SquareIndex; amount: number }
  | {
      type: "ferryRent";
      playerId: PlayerId;
      ownerId: PlayerId;
      square: SquareIndex;
      owned: number;
      baseRent: number;
      multiplier: number;
      amount: number;
    }
  | {
      type: "utilityRent";
      playerId: PlayerId;
      ownerId: PlayerId;
      square: SquareIndex;
      total: number;
      multiplier: number;
      amount: number;
    }
  | { type: "utilityDiceRolled"; playerId: PlayerId; dice: [number, number]; total: number }
  | { type: "rentWaived"; playerId: PlayerId; ownerId: PlayerId; square: SquareIndex }
  | { type: "debtStarted"; playerId: PlayerId; creditors: Creditor[]; reason: DebtReason }
  | { type: "debtPaid"; playerId: PlayerId; creditors: Creditor[]; toPot: boolean }
  | {
      type: "cardDrawn";
      playerId: PlayerId;
      deckId: DeckId;
      cardId: CardId;
      effect: CardEffect;
    }
  | { type: "deckShuffled"; deckId: DeckId }
  | { type: "cardReceived"; playerId: PlayerId; amount: number }
  | { type: "cardPaid"; playerId: PlayerId; creditorId: PlayerId | null; amount: number }
  | { type: "jailCardKept"; playerId: PlayerId; cardId: CardId }
  | { type: "jailCardUsed"; playerId: PlayerId; cardId: CardId }
  | { type: "auctionStarted"; square: SquareIndex; reason: "declined" | "bankruptcy" }
  | { type: "bidPlaced"; playerId: PlayerId; amount: number }
  | { type: "auctionPassed"; playerId: PlayerId; auto: boolean }
  | { type: "auctionWon"; playerId: PlayerId; square: SquareIndex; amount: number }
  | { type: "auctionEnded"; square: SquareIndex; reason: "noBids" | "cancelled" }
  | {
      type: "tradeProposed";
      tradeId: number;
      playerId: PlayerId;
      partnerId: PlayerId;
      offer: TradeSide;
      request: TradeSide;
    }
  | {
      type: "tradeAccepted";
      tradeId: number;
      /** The recipient. */
      playerId: PlayerId;
      partnerId: PlayerId;
      offer: TradeSide;
      request: TradeSide;
    }
  | { type: "tradeDeclined"; tradeId: number; playerId: PlayerId; partnerId: PlayerId }
  | { type: "tradeWithdrawn"; tradeId: number; playerId: PlayerId; partnerId: PlayerId }
  | {
      type: "tradeLapsed";
      tradeId: number;
      /** The proposer. */
      playerId: PlayerId;
      partnerId: PlayerId;
      reason: "invalid" | "skipped" | "removed" | "bankrupt";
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
  /** K$ in the pot; null without the variant. */
  pot: number | null;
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
  buildings: Record<string, number>;
  mortgaged: string[];
  interestDue: string[];
  /** Houses and hotels left in the bank. */
  supply: { houses: number; hotels: number };
  debts: Debt[];
  /** Current rent per owned property or ferry square (0 when mortgaged). Utilities are not here. */
  rents: Record<string, number>;
  /** Ferry rent by the number of ferries the owner holds (index 0 = one ferry). */
  ferryRents: number[];
  /** Utility factor by the number of utilities the owner holds (index 0 = one utility). */
  utilityMultipliers: number[];
  /** Current factor per owned utility square ID (0 when mortgaged); rent = dice total × factor. */
  utilityFactors: Record<string, number>;
  /** Mortgage, redeem and building sale amounts per owned ownable square. */
  terms: Record<string, { mortgage: number; redeem: number; sell: number }>;
  log: LogEntry[];
  /** Square index of the active player's open offer (phase `buy`), else null. */
  offerSquare: SquareIndex | null;
  /** Jail fee in K$, so the client shows the amount without knowing rules. */
  jailFee: number;
  deckCounts: Record<DeckId, number>;
  auction: {
    square: SquareIndex;
    highBid: number;
    highBidderId: PlayerId | null;
    bidderId: PlayerId;
    passedIds: PlayerId[];
    /** Lowest bid the current bidder may place. */
    minBid: number;
  } | null;
  auctionQueue: SquareIndex[];
  /** The open trade offer; `interest` is what each side pays on acceptance (proposer, recipient). */
  trade: {
    id: number;
    fromId: PlayerId;
    toId: PlayerId;
    offer: TradeSide;
    request: TradeSide;
    interest: { from: number; to: number };
  } | null;
  /** Owned ownable square IDs in board order whose group has no buildings. */
  tradeable: string[];
  /** Number of held Freibrief cards per player. */
  jailCards: Record<PlayerId, number>;
  /** What the viewer may do right now, so the client works out no rules. */
  allowed: {
    rollDice: boolean;
    endTurn: boolean;
    buyProperty: boolean;
    declineProperty: boolean;
    payJailFee: boolean;
    build: string[];
    sellBuilding: string[];
    mortgage: string[];
    redeem: string[];
    payDebt: boolean;
    declareBankruptcy: boolean;
    bid: boolean;
    passAuction: boolean;
    useJailCard: boolean;
    /** Partner IDs the viewer may propose to; empty = not allowed. */
    proposeTrade: string[];
    acceptTrade: boolean;
    declineTrade: boolean;
    withdrawTrade: boolean;
  };
}
