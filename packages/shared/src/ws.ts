import { z } from "zod";
import { lobbySettingsSchema, roomViewSchema } from "./view.js";

const squareIdSchema = z.string().min(1).max(64);

const tradeSideInputSchema = z.strictObject({
  money: z.number().int().min(0).max(1_000_000),
  squares: z.array(squareIdSchema).max(40),
  jailCards: z.number().int().min(0).max(16),
});

export const actionSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("rollDice") }),
  z.strictObject({ type: z.literal("endTurn") }),
  z.strictObject({ type: z.literal("buyProperty") }),
  z.strictObject({ type: z.literal("declineProperty") }),
  z.strictObject({ type: z.literal("payJailFee") }),
  z.strictObject({ type: z.literal("build"), squareId: squareIdSchema }),
  z.strictObject({ type: z.literal("sellBuilding"), squareId: squareIdSchema }),
  z.strictObject({ type: z.literal("mortgage"), squareId: squareIdSchema }),
  z.strictObject({ type: z.literal("redeem"), squareId: squareIdSchema }),
  z.strictObject({ type: z.literal("payDebt") }),
  z.strictObject({ type: z.literal("declareBankruptcy") }),
  z.strictObject({
    type: z.literal("bid"),
    amount: z.number().int().min(1).max(1_000_000),
  }),
  z.strictObject({ type: z.literal("passAuction") }),
  z.strictObject({ type: z.literal("useJailCard") }),
  z.strictObject({
    type: z.literal("proposeTrade"),
    partnerId: z.string().min(1).max(64),
    offer: tradeSideInputSchema,
    request: tradeSideInputSchema,
  }),
  z.strictObject({ type: z.literal("acceptTrade"), tradeId: z.number().int().min(1) }),
  z.strictObject({ type: z.literal("declineTrade"), tradeId: z.number().int().min(1) }),
  z.strictObject({ type: z.literal("withdrawTrade") }),
]);
export type ActionMessage = z.infer<typeof actionSchema>;

/**
 * Host actions. `skipTurn` and `removePlayer` run through the engine (`applyHostAction`);
 * `transferHost` is a room matter the server handles itself, without the engine.
 */
export const hostActionSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("skipTurn"), turn: z.number().int().min(1) }),
  z.strictObject({ type: z.literal("removePlayer"), playerId: z.string().min(1).max(64) }),
  z.strictObject({ type: z.literal("transferHost"), playerId: z.string().min(1).max(64) }),
]);
export type HostActionMessage = z.infer<typeof hostActionSchema>;

export const clientMessageSchema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("hello"),
    roomId: z.string().min(1).max(32),
    token: z.string().min(1).max(256),
  }),
  z.strictObject({ type: z.literal("start") }),
  z.strictObject({
    type: z.literal("action"),
    reqId: z.string().max(64).optional(),
    action: actionSchema,
  }),
  /** Host only, lobby only: at least one setting field (`pot`); a bare settings message is rejected. */
  z
    .strictObject({ type: z.literal("settings"), ...lobbySettingsSchema.partial().shape })
    .refine(
      (m) => Object.entries(m).some(([key, value]) => key !== "type" && value !== undefined),
      { message: "settings needs at least one setting" },
    ),
  /** Host only. */
  z.strictObject({
    type: z.literal("host"),
    reqId: z.string().max(64).optional(),
    action: hostActionSchema,
  }),
  /** Host only, only after the game ended. */
  z.strictObject({ type: z.literal("backToLobby") }),
]);
export type ClientMessage = z.infer<typeof clientMessageSchema>;

/** Close codes used by the server. */
export const WS_CLOSE_HELLO_FAILED = 4001;
export const WS_CLOSE_REPLACED = 4002;
export const WS_CLOSE_RATE_LIMITED = 4003;
/** The host removed this player: the client drops its token and does not reconnect. */
export const WS_CLOSE_REMOVED = 4004;
/** Hello timed out or its first message was invalid; the client may retry. */
export const WS_CLOSE_HELLO_RETRY = 4005;

export const wsErrorCodeSchema = z.enum([
  // protocol
  "BAD_MESSAGE",
  "NOT_AUTHENTICATED",
  "RATE_LIMITED",
  "NOT_HOST",
  "NOT_IN_LOBBY",
  "NOT_IN_GAME",
  "NOT_ENOUGH_PLAYERS",
  "START_FAILED",
  "INTERNAL",
  /** The stored game state has another version and was not loaded; the room is ended. */
  "STATE_UNSUPPORTED",
  /** `backToLobby` before the game has ended. */
  "NOT_FINISHED",
  "CANNOT_REMOVE_SELF",
  /** `transferHost` to the player who already is the host. */
  "ALREADY_HOST",
  /** `transferHost` to a player without a connection. */
  "NOT_PRESENT",
  // engine action errors
  "NOT_YOUR_TURN",
  "WRONG_PHASE",
  "GAME_OVER",
  "UNKNOWN_ACTION",
  "UNKNOWN_BOARD",
  "STALE_TURN",
  "UNKNOWN_PLAYER",
  "PLAYER_REMOVED",
  "NOT_ENOUGH_MONEY",
  "UNKNOWN_SQUARE",
  "NOT_OWNER",
  "GROUP_INCOMPLETE",
  "GROUP_MORTGAGED",
  "UNEVEN_BUILDING",
  "MAX_LEVEL",
  "NO_SUPPLY",
  "NO_BUILDING",
  "HAS_BUILDINGS",
  "ALREADY_MORTGAGED",
  "NOT_MORTGAGED",
  "BID_TOO_LOW",
  "NO_JAIL_CARD",
  "TRADE_PENDING",
  "INVALID_PARTNER",
  "INVALID_TRADE",
  "EMPTY_TRADE",
  "STALE_TRADE",
]);
export type WsErrorCode = z.infer<typeof wsErrorCodeSchema>;

export const serverMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("snapshot"), view: roomViewSchema }),
  z.object({
    type: z.literal("error"),
    code: wsErrorCodeSchema,
    reqId: z.string().max(64).optional(),
  }),
]);
export type ServerMessage = z.infer<typeof serverMessageSchema>;
