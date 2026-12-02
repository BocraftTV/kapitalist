import { describe, expect, it } from "vitest";
import { formatRoomId, isValidRoomId, normalizeRoomId } from "./room-id.js";

describe("room ids", () => {
  it("normalizes and formats", () => {
    expect(normalizeRoomId("  k7m-2xq ")).toBe("K7M2XQ");
    expect(normalizeRoomId("k7m 2xq")).toBe("K7M2XQ");
    expect(formatRoomId("K7M2XQ")).toBe("K7M-2XQ");
    expect(formatRoomId("bad")).toBe("bad");
  });

  it("validates length and alphabet", () => {
    expect(isValidRoomId("K7M2XQ")).toBe(true);
    expect(isValidRoomId("K7M2X")).toBe(false);
    expect(isValidRoomId("K7M2XO")).toBe(false);
    expect(isValidRoomId("K7M2X1")).toBe(false);
  });
});
