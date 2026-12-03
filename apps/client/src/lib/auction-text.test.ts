import { describe, expect, it } from "vitest";
import {
  auctionReason,
  auctionTitle,
  auctionTurnText,
  highBidText,
  jailCardText,
  minBidLabel,
  parseBid,
  queuedText,
} from "./auction-text.js";

describe("auction text", () => {
  it("finds the reason from the newest auctionStarted", () => {
    const log = [
      { seq: 1, turn: 1, event: { type: "auctionStarted", square: 1, reason: "declined" } },
      { seq: 2, turn: 1, event: { type: "auctionStarted", square: 2, reason: "bankruptcy" } },
    ] as never;
    expect(auctionReason(log)).toBe("bankruptcy");
    expect(auctionReason([])).toBe("declined");
  });

  it("formats texts", () => {
    expect(auctionTitle("Gasse", "declined")).toBe("Auktion: Gasse");
    expect(auctionTitle("Gasse", "bankruptcy")).toContain("Insolvenz");
    expect(highBidText(0, null)).toBe("Noch kein Gebot");
    expect(highBidText(1500, "Anna")).toBe("Höchstgebot: 1.500 K$ von Anna");
    expect(auctionTurnText("Ben", true)).toBe("Du bist mit Bieten dran");
    expect(auctionTurnText("Ben", false)).toBe("Ben ist mit Bieten dran");
    expect(queuedText(0)).toBe("");
    expect(queuedText(1)).toContain("1 Grundstück");
    expect(queuedText(3)).toContain("3 Grundstücke");
    expect(minBidLabel(10)).toBe("Mindestgebot 10 K$");
    expect(jailCardText(1)).toBe("1 Freibrief");
    expect(jailCardText(2)).toBe("2 Freibriefe");
  });

  it("parses bids", () => {
    expect(parseBid(" 120 ")).toBe(120);
    expect(parseBid("0")).toBeNull();
    expect(parseBid("-5")).toBeNull();
    expect(parseBid("1.5")).toBeNull();
    expect(parseBid("")).toBeNull();
  });
});
