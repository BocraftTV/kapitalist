import { z } from "zod";

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 6;
export const MAX_NAME_LENGTH = 16;

const hasControlChars = (s: string) => /\p{Cc}/u.test(s);
const hasDisallowedFormatChars = (s: string) =>
  [...s].some((c) => /\p{Cf}/u.test(c) && c !== "\u200D");
const hasVariationSelectorsOutsideEmoji = (s: string) =>
  /[\uFE00-\uFE0D]|[\u{E0100}-\u{E01EF}]|(?<!\p{Emoji})[\uFE0E\uFE0F]/u.test(s);

/** 1-16 NFC-normalized code points after trimming; no control characters or invisible formatting. */
export const playerNameSchema = z
  .string()
  .refine((s) => !hasDisallowedFormatChars(s), "name must not contain format control characters")
  .refine(
    (s) => !hasVariationSelectorsOutsideEmoji(s),
    "name must not contain invisible variation selectors",
  )
  .trim()
  .transform((s) => s.normalize("NFC"))
  .refine(
    (s) => [...s].length >= 1 && [...s].length <= MAX_NAME_LENGTH,
    "name must be 1-16 characters",
  )
  .refine((s) => !hasControlChars(s), "name must not contain control characters");

export const createRoomRequestSchema = z.strictObject({
  createCode: z.string().min(1).max(200),
  hostName: playerNameSchema,
});
export type CreateRoomRequest = z.infer<typeof createRoomRequestSchema>;

export const joinRoomRequestSchema = z.strictObject({ name: playerNameSchema });
export type JoinRoomRequest = z.infer<typeof joinRoomRequestSchema>;

export const joinResponseSchema = z.object({ playerId: z.string(), playerToken: z.string() });
export type JoinResponse = z.infer<typeof joinResponseSchema>;

export const createRoomResponseSchema = joinResponseSchema.extend({ roomId: z.string() });
export type CreateRoomResponse = z.infer<typeof createRoomResponseSchema>;

export const httpErrorCodeSchema = z.enum([
  "VALIDATION",
  "BAD_CREATE_CODE",
  "ROOM_NOT_FOUND",
  "ROOM_NOT_JOINABLE",
  "ROOM_FULL",
  "NAME_TAKEN",
  "RATE_LIMITED",
  "NOT_FOUND",
  "INTERNAL",
]);
export type HttpErrorCode = z.infer<typeof httpErrorCodeSchema>;

export const httpErrorSchema = z.object({
  error: z.object({ code: httpErrorCodeSchema, message: z.string() }),
});
export type HttpError = z.infer<typeof httpErrorSchema>;

export const roomStatusSchema = z.enum(["lobby", "playing", "finished"]);
export type RoomStatus = z.infer<typeof roomStatusSchema>;
