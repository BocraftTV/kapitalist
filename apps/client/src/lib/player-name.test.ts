import { describe, expect, it } from "vitest";
import { isolatePlayerName } from "./player-name.js";

describe("isolatePlayerName", () => {
  it("wraps names in Unicode bidi isolate controls", () => {
    expect([...isolatePlayerName("Anna")].map((c) => c.codePointAt(0))).toEqual([
      0x2068, 0x41, 0x6e, 0x6e, 0x61, 0x2069,
    ]);
  });
});
