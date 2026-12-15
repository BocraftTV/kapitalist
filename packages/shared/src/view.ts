import { z } from "zod";
import { roomStatusSchema } from "./http.js";

export const turnPhaseSchema = z.enum(["roll", "buy", "end", "debt", "auction", "trade"]);

export const rollRecordSchema = z.object({
  seq: z.number().int().nonnegative(),
  playerId: z.string(),
  dice: z.tuple([z.number().int(), z.number().int()]),
  total: z.number().int(),
  from: z.number().int().nonnegative(),
  to: z.number().int().nonnegative(),
});

const playerIdSchema = z.string();
const squareIndexSchema = z.number().int().nonnegative();
const moneySchema = z.number().int().nonnegative();

/** One creditor of a debt; `playerId` null is the bank. */
export const creditorSchema = z.object({
  playerId: playerIdSchema.nullable(),
  amount: moneySchema,
});
export const debtReasonSchema = z.enum(["rent", "jailFee", "card", "tax"]);
export const debtSchema = z.object({
  debtorId: playerIdSchema,
  creditors: z.array(creditorSchema),
  reason: debtReasonSchema,
});

/** One side of a trade offer: what a player gives. */
export const tradeSideSchema = z.object({
  money: moneySchema,
  squares: z.array(z.string()),
  jailCards: z.number().int().nonnegative(),
});
export type TradeSideMessage = z.infer<typeof tradeSideSchema>;

/** Mirrors `CardEffect` of the engine; `moveBy` steps may be negative. */
export const cardEffectSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("moveTo"), squareId: z.string() }),
  z.object({ type: z.literal("moveBy"), steps: z.number().int() }),
  z.object({ type: z.literal("receive"), amount: moneySchema }),
  z.object({ type: z.literal("pay"), amount: moneySchema }),
  z.object({ type: z.literal("payPerBuilding"), perHouse: moneySchema, perHotel: moneySchema }),
  z.object({ type: z.literal("goToJail") }),
  z.object({ type: z.literal("jailFree") }),
  z.object({ type: z.literal("payEachPlayer"), amount: moneySchema }),
  z.object({ type: z.literal("collectFromEachPlayer"), amount: moneySchema }),
  z.object({ type: z.literal("moveToNearest"), kind: z.enum(["ferry", "utility"]) }),
]);
export type CardEffectMessage = z.infer<typeof cardEffectSchema>;

/** Mirrors `GameEvent` of the engine; `protocol.test.ts` checks the two stay equal. */
export const gameEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("gameStarted"), firstPlayerId: playerIdSchema }),
  z.object({
    type: z.literal("turnStarted"),
    playerId: playerIdSchema,
    turn: z.number().int(),
  }),
  z.object({
    type: z.literal("diceRolled"),
    playerId: playerIdSchema,
    dice: z.tuple([z.number().int(), z.number().int()]),
    total: z.number().int(),
    from: squareIndexSchema,
    to: squareIndexSchema,
  }),
  z.object({ type: z.literal("passedStart"), playerId: playerIdSchema, amount: moneySchema }),
  z.object({
    type: z.literal("propertyOffered"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    price: moneySchema,
  }),
  z.object({
    type: z.literal("propertyBought"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    price: moneySchema,
  }),
  z.object({
    type: z.literal("propertyDeclined"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
  }),
  z.object({
    type: z.literal("offerLapsed"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
  }),
  z.object({
    type: z.literal("rentPaid"),
    playerId: playerIdSchema,
    ownerId: playerIdSchema,
    square: squareIndexSchema,
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("taxPaid"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    amount: moneySchema,
    toPot: z.boolean(),
  }),
  z.object({
    type: z.literal("ferryRent"),
    playerId: playerIdSchema,
    ownerId: playerIdSchema,
    square: squareIndexSchema,
    owned: z.number().int().min(1),
    baseRent: moneySchema,
    multiplier: z.number().int().positive(),
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("utilityRent"),
    playerId: playerIdSchema,
    ownerId: playerIdSchema,
    square: squareIndexSchema,
    total: z.number().int().nonnegative(),
    multiplier: z.number().int().positive(),
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("utilityDiceRolled"),
    playerId: playerIdSchema,
    dice: z.tuple([z.number().int(), z.number().int()]),
    total: z.number().int(),
  }),
  z.object({
    type: z.literal("rentWaived"),
    playerId: playerIdSchema,
    ownerId: playerIdSchema,
    square: squareIndexSchema,
  }),
  z.object({
    type: z.literal("sentToJail"),
    playerId: playerIdSchema,
    reason: z.enum(["square", "doubles", "card"]),
  }),
  z.object({
    type: z.literal("jailFeePaid"),
    playerId: playerIdSchema,
    amount: moneySchema,
    forced: z.boolean(),
    toPot: z.boolean(),
  }),
  z.object({ type: z.literal("jailEscaped"), playerId: playerIdSchema }),
  z.object({
    type: z.literal("jailRollFailed"),
    playerId: playerIdSchema,
    attempts: z.number().int().nonnegative(),
  }),
  z.object({
    type: z.literal("bankrupt"),
    playerId: playerIdSchema,
    creditorIds: z.array(playerIdSchema),
    heirId: playerIdSchema.nullable(),
    /** Passed to players. */
    money: moneySchema,
    /** Paid by the bank for sold buildings. */
    buildingSale: moneySchema,
    toBank: moneySchema,
  }),
  z.object({
    type: z.literal("buildingBought"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    level: z.number().int().min(1).max(5),
    cost: moneySchema,
  }),
  z.object({
    type: z.literal("buildingSold"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    from: z.number().int().min(1).max(5),
    level: z.number().int().min(0).max(4),
    refund: moneySchema,
  }),
  z.object({
    type: z.literal("mortgageTaken"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("mortgageRedeemed"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("mortgageInterestPaid"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("mortgageInterestDeferred"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
  }),
  z.object({
    type: z.literal("debtStarted"),
    playerId: playerIdSchema,
    creditors: z.array(creditorSchema),
    reason: debtReasonSchema,
  }),
  z.object({
    type: z.literal("debtPaid"),
    playerId: playerIdSchema,
    creditors: z.array(creditorSchema),
    toPot: z.boolean(),
  }),
  z.object({
    type: z.literal("potWon"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("cardDrawn"),
    playerId: playerIdSchema,
    deckId: z.string(),
    cardId: z.string(),
    effect: cardEffectSchema,
  }),
  z.object({ type: z.literal("deckShuffled"), deckId: z.string() }),
  z.object({ type: z.literal("cardReceived"), playerId: playerIdSchema, amount: moneySchema }),
  z.object({
    type: z.literal("cardPaid"),
    playerId: playerIdSchema,
    creditorId: playerIdSchema.nullable(),
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("jailCardKept"),
    playerId: playerIdSchema,
    cardId: z.string(),
  }),
  z.object({
    type: z.literal("jailCardUsed"),
    playerId: playerIdSchema,
    cardId: z.string(),
  }),
  z.object({
    type: z.literal("auctionStarted"),
    square: squareIndexSchema,
    reason: z.enum(["declined", "bankruptcy"]),
  }),
  z.object({ type: z.literal("bidPlaced"), playerId: playerIdSchema, amount: moneySchema }),
  z.object({ type: z.literal("auctionPassed"), playerId: playerIdSchema, auto: z.boolean() }),
  z.object({
    type: z.literal("auctionWon"),
    playerId: playerIdSchema,
    square: squareIndexSchema,
    amount: moneySchema,
  }),
  z.object({
    type: z.literal("auctionEnded"),
    square: squareIndexSchema,
    reason: z.enum(["noBids", "cancelled"]),
  }),
  z.object({ type: z.literal("turnEnded"), playerId: playerIdSchema, turn: z.number().int() }),
  z.object({ type: z.literal("turnSkipped"), playerId: playerIdSchema, turn: z.number().int() }),
  z.object({
    type: z.literal("tradeProposed"),
    tradeId: z.number().int(),
    playerId: playerIdSchema,
    partnerId: playerIdSchema,
    offer: tradeSideSchema,
    request: tradeSideSchema,
  }),
  z.object({
    type: z.literal("tradeAccepted"),
    tradeId: z.number().int(),
    playerId: playerIdSchema,
    partnerId: playerIdSchema,
    offer: tradeSideSchema,
    request: tradeSideSchema,
  }),
  z.object({
    type: z.literal("tradeDeclined"),
    tradeId: z.number().int(),
    playerId: playerIdSchema,
    partnerId: playerIdSchema,
  }),
  z.object({
    type: z.literal("tradeWithdrawn"),
    tradeId: z.number().int(),
    playerId: playerIdSchema,
    partnerId: playerIdSchema,
  }),
  z.object({
    type: z.literal("tradeLapsed"),
    tradeId: z.number().int(),
    playerId: playerIdSchema,
    partnerId: playerIdSchema,
    reason: z.enum(["invalid", "skipped", "removed", "bankrupt"]),
  }),
  z.object({ type: z.literal("playerRemoved"), playerId: playerIdSchema }),
  z.object({ type: z.literal("gameEnded"), winnerIds: z.array(playerIdSchema) }),
]);
export type GameEventMessage = z.infer<typeof gameEventSchema>;

export const logEntrySchema = z.object({
  seq: z.number().int().nonnegative(),
  event: gameEventSchema,
});

const tradeViewSchema = z.object({
  id: z.number().int().min(1),
  fromId: playerIdSchema,
  toId: playerIdSchema,
  offer: tradeSideSchema,
  request: tradeSideSchema,
  /** Interest in K$ each side pays on acceptance for received mortgaged squares. */
  interest: z.object({ from: moneySchema, to: moneySchema }),
});
export type TradeViewMessage = z.infer<typeof tradeViewSchema>;

const termsSchema = z.object({ mortgage: moneySchema, redeem: moneySchema, sell: moneySchema });

/** Mirrors `GameView` of the engine; `protocol.test.ts` checks the two stay equal. */
export const gameViewSchema = z.object({
  boardId: z.string(),
  playerOrder: z.array(z.string()),
  activePlayerId: z.string(),
  turnPhase: turnPhaseSchema,
  turn: z.number().int().min(1),
  positions: z.record(z.string(), z.number().int().nonnegative()),
  lastRoll: rollRecordSchema.nullable(),
  winnerIds: z.array(z.string()),
  removedPlayerIds: z.array(z.string()),
  bankruptPlayerIds: z.array(z.string()),
  /** Balance in K$ per player. */
  money: z.record(z.string(), z.number().int().nonnegative()),
  /** Property square ID to owner; free squares have no key. */
  owners: z.record(z.string(), z.string()),
  /** Key present = in jail; value = failed attempts. */
  jail: z.record(z.string(), z.number().int().min(0).max(2)),
  doublesInTurn: z.number().int().min(0).max(2),
  /** Square index of the active player's open offer (phase "buy"), else null. */
  offerSquare: z.number().int().nonnegative().nullable(),
  /** Jail fee in K$, so the client shows the amount without knowing rules. */
  jailFee: z.number().int().positive(),
  deckCounts: z.record(z.string(), z.number().int().nonnegative()),
  /** Building level per square ID (1..5); no key = no building. */
  buildings: z.record(z.string(), z.number().int().min(1).max(5)),
  mortgaged: z.array(z.string()),
  /** Mortgaged squares whose interest was left open after a takeover. */
  interestDue: z.array(z.string()),
  /** K$ in the public pot; `null` when the variant "Topf" is off. */
  pot: moneySchema.nullable(),
  /** Buildings left in the bank. */
  supply: z.object({
    houses: z.number().int().nonnegative(),
    hotels: z.number().int().nonnegative(),
  }),
  /** Debt queue; `[0]` is the current one. Non-empty only in phase "debt". */
  debts: z.array(debtSchema),
  /** Current rent per owned property and ferry square ID (0 when mortgaged); utilities are not listed. */
  rents: z.record(z.string(), moneySchema),
  /** Ferry rent by the number of ferries the owner holds (index 0 = one ferry). */
  ferryRents: z.array(moneySchema),
  /** Utility factor by the number of utilities the owner holds (index 0 = one utility). */
  utilityMultipliers: z.array(z.number().int().positive()),
  /** Current factor per owned utility square ID (0 when mortgaged); rent = dice total × factor. */
  utilityFactors: z.record(z.string(), z.number().int().nonnegative()),
  /** Mortgage, redeem and sale amounts per owned ownable square ID; `sell` is 0 for ferries and utilities. */
  terms: z.record(z.string(), termsSchema),
  /** The running auction (phase "auction"), else null. `highBid` 0 = no bid yet. */
  auction: z
    .object({
      square: squareIndexSchema,
      highBid: moneySchema,
      highBidderId: playerIdSchema.nullable(),
      bidderId: playerIdSchema,
      passedIds: z.array(playerIdSchema),
      minBid: moneySchema,
    })
    .nullable(),
  /** Squares still waiting for an auction (bankruptcy), in order. */
  auctionQueue: z.array(squareIndexSchema),
  /** The open trade offer (phase "trade"), else null. */
  trade: tradeViewSchema.nullable(),
  /** Owned ownable square IDs in board order whose group has no buildings (ferries and utilities always). */
  tradeable: z.array(z.string()),
  /** Number of kept jail-free cards per player. */
  jailCards: z.record(z.string(), z.number().int().nonnegative()),
  /** The last events, oldest first. */
  log: z.array(logEntrySchema),
  /** What the viewer may do right now; the client works out no rules. */
  allowed: z.object({
    rollDice: z.boolean(),
    endTurn: z.boolean(),
    buyProperty: z.boolean(),
    declineProperty: z.boolean(),
    payJailFee: z.boolean(),
    build: z.array(z.string()),
    sellBuilding: z.array(z.string()),
    mortgage: z.array(z.string()),
    redeem: z.array(z.string()),
    payDebt: z.boolean(),
    declareBankruptcy: z.boolean(),
    bid: z.boolean(),
    passAuction: z.boolean(),
    useJailCard: z.boolean(),
    /** Partner IDs the viewer may propose to; empty = not allowed. */
    proposeTrade: z.array(z.string()),
    acceptTrade: z.boolean(),
    declineTrade: z.boolean(),
    withdrawTrade: z.boolean(),
  }),
});
export type GameViewMessage = z.infer<typeof gameViewSchema>;

/**
 * Lobby settings of a room. Every field mirrors a typed field of the engine `RuleConfig`
 * (with a default there); `pot` is the variant "Topf".
 */
export const lobbySettingsSchema = z.strictObject({ pot: z.boolean() });
export type LobbySettings = z.infer<typeof lobbySettingsSchema>;

/** Why a room was ended without a normal game end. */
export const endReasonSchema = z.enum(["stateUnsupported"]);
export type EndReason = z.infer<typeof endReasonSchema>;

export const roomViewSchema = z.object({
  roomId: z.string(),
  status: roomStatusSchema,
  /** Counts persisted changes only; presence changes keep the version. */
  version: z.number().int().nonnegative(),
  you: z.object({ playerId: z.string(), isHost: z.boolean() }),
  players: z.array(
    z.object({
      id: z.string(),
      name: z.string(),
      seat: z.number().int().nonnegative(),
      isHost: z.boolean(),
      connected: z.boolean(),
      /** Removed by the host; in the lobby always false, because removed rows are deleted there. */
      removed: z.boolean(),
    }),
  ),
  /** The lobby choice; once the game runs the value in the game state (public, same for all). */
  settings: lobbySettingsSchema,
  /** Number of the game in this room, from 1; rises with every "back to the lobby". */
  gameNo: z.number().int().min(1),
  /** Origin for the lobby QR code (`KAPITALIST_PUBLIC_URL`). Only in the lobby, else `null`. */
  publicUrl: z.string().nullable(),
  /** Set when the room was ended because the stored game could not be loaded. */
  endReason: endReasonSchema.nullable(),
  game: gameViewSchema.nullable(),
});
export type RoomView = z.infer<typeof roomViewSchema>;
