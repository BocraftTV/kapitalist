import { z } from "zod";
import { roomStatusSchema } from "./http.js";

export const turnPhaseSchema = z.enum(["roll", "buy", "end"]);

export const rollRecordSchema = z.object({
  seq: z.number().int().nonnegative(),
  playerId: z.string(),
  dice: z.tuple([z.number().int(), z.number().int()]),
  total: z.number().int(),
  from: z.number().int().nonnegative(),
  to: z.number().int().nonnegative(),
});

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
  /** What the viewer may do right now; the client works out no rules. */
  allowed: z.object({
    rollDice: z.boolean(),
    endTurn: z.boolean(),
    buyProperty: z.boolean(),
    declineProperty: z.boolean(),
    payJailFee: z.boolean(),
  }),
});
export type GameViewMessage = z.infer<typeof gameViewSchema>;

/**
 * Lobby settings of a room. There is no variant yet; the first variant field goes here
 * (as a typed field with a default in the engine `RuleConfig`).
 */
export const lobbySettingsSchema = z.strictObject({});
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
