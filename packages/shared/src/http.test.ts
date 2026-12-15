import { describe, expect, it } from "vitest";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  createRoomRequestSchema,
  joinRoomRequestSchema,
  playerNameSchema,
  roomStatusSchema,
} from "./http.js";

describe("playerNameSchema", () => {
  it("trims", () => {
    expect(playerNameSchema.parse("  Anna ")).toBe("Anna");
  });
  it("rejects empty and whitespace-only names", () => {
    expect(playerNameSchema.safeParse("").success).toBe(false);
    expect(playerNameSchema.safeParse("   ").success).toBe(false);
  });
  it("counts code points: 16 ok, 17 rejected", () => {
    expect(playerNameSchema.safeParse("😀".repeat(16)).success).toBe(true);
    expect(playerNameSchema.safeParse("😀".repeat(17)).success).toBe(false);
  });
  it("rejects control characters", () => {
    expect(playerNameSchema.safeParse("An\u0000na").success).toBe(false);
    expect(playerNameSchema.safeParse("An\nna").success).toBe(false);
  });
  it("normalizes to NFC and rejects format controls and non-emoji variation selectors", () => {
    expect(playerNameSchema.parse("Jo\u0308rg")).toBe("Jörg");
    for (const control of [
      "\u00AD",
      "\u061C",
      "\u180E",
      "\u200C",
      "\u200E",
      "\u200F",
      "\u200B",
      "\u2060",
      "\u2061",
      "\u2062",
      "\u2063",
      "\u2064",
      "\uFEFF",
      "\u202A",
      "\u202B",
      "\u202C",
      "\u202D",
      "\u202E",
      "\u2066",
      "\u2067",
      "\u2068",
      "\u2069",
    ]) {
      expect(playerNameSchema.safeParse(`An${control}na`).success).toBe(false);
    }
    expect(playerNameSchema.safeParse("\uFEFFAnna").success).toBe(false);
    expect(playerNameSchema.safeParse("Anna\uFE0F").success).toBe(false);
    expect(playerNameSchema.safeParse("漢\u{E0100}").success).toBe(false);
    expect(playerNameSchema.safeParse("❤️").success).toBe(true);
    expect(playerNameSchema.safeParse("👨‍👩‍👧‍👦").success).toBe(true);
  });
});

describe("requests", () => {
  it("creates without mapId", () => {
    expect(createRoomRequestSchema.parse({ createCode: "x", hostName: "Anna" })).toEqual({
      createCode: "x",
      hostName: "Anna",
    });
  });
  it("rejects extra fields (strict)", () => {
    expect(
      createRoomRequestSchema.safeParse({ createCode: "x", hostName: "Anna", mapId: "a" }).success,
    ).toBe(false);
    expect(joinRoomRequestSchema.safeParse({ name: "Bo", extra: 1 }).success).toBe(false);
  });
});

describe("constants", () => {
  it("player limits and room status", () => {
    expect(MIN_PLAYERS).toBe(2);
    expect(MAX_PLAYERS).toBe(6);
    expect(roomStatusSchema.options).toEqual(["lobby", "playing", "finished"]);
  });
});
