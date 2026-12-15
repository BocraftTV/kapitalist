import { describe, expect, it } from "vitest";
import { httpErrorCodeSchema, wsErrorCodeSchema } from "@kapitalist/shared";
import { httpErrorText, wsErrorText } from "./messages.js";

describe("messages", () => {
  it("has a non-empty German text for every error code", () => {
    for (const code of httpErrorCodeSchema.options)
      expect(httpErrorText[code].length).toBeGreaterThan(0);
    for (const code of wsErrorCodeSchema.options)
      expect(wsErrorText[code].length).toBeGreaterThan(0);
    expect(httpErrorText.NETWORK.length).toBeGreaterThan(0);
  });

  it("explains an unsupported saved state", () => {
    expect(wsErrorText.STATE_UNSUPPORTED).toBe(
      "Dieser Spielstand passt nicht zu dieser Version. Die Partie wurde beendet.",
    );
  });

  it("uses Freibrief for a missing jail card", () => {
    expect(wsErrorText.NO_JAIL_CARD).toBe("Du hast keinen Freibrief.");
  });
});
