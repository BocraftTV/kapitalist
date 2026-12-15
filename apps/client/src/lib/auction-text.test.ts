import { describe, expect, it } from "vitest";
import type { GameViewMessage } from "@kapitalist/shared";
import {
  auctionReason,
  auctionStartSequence,
  auctionTitle,
  auctionTurnText,
  highBidText,
  jailCardText,
  minBidLabel,
  parseBid,
  queuedText,
  quickBids,
} from "./auction-text.js";

describe("auction text", () => {
  it("finds the reason from the newest auctionStarted", () => {
    const log = [
      { seq: 1, turn: 1, event: { type: "auctionStarted", square: 1, reason: "declined" } },
      { seq: 2, turn: 1, event: { type: "auctionStarted", square: 2, reason: "bankruptcy" } },
    ] as unknown as GameViewMessage["log"];
    expect(auctionReason(log)).toBe("bankruptcy");
    expect(auctionReason([])).toBe("declined");
  });

  it("keeps the active auction sequence when its start falls out of the log", () => {
    const log = [
      { seq: 1, turn: 1, event: { type: "auctionStarted", square: 1, reason: "declined" } },
      ...Array.from({ length: 30 }, (_, index) => ({
        seq: index + 2,
        turn: 1,
        event: { type: "bidPlaced", playerId: "p1", amount: index + 1 },
      })),
    ] as unknown as GameViewMessage["log"];

    expect(log).toHaveLength(31);
    expect(auctionStartSequence(log.slice(1), 1)).toBe(1);
    expect(auctionStartSequence(log, null)).toBe(1);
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

  it("marks quick bids the bidder cannot afford", () => {
    expect(quickBids(10, 1500)).toEqual([
      { step: 50, amount: 60, affordable: true },
      { step: 100, amount: 110, affordable: true },
    ]);
    expect(quickBids(10, 80).map((q) => q.affordable)).toEqual([true, false]);
    expect(quickBids(10, 110).map((q) => q.affordable)).toEqual([true, true]);
    expect(quickBids(10, 59).map((q) => q.affordable)).toEqual([false, false]);
  });

  it("parses bids", () => {
    expect(parseBid(" 120 ")).toBe(120);
    expect(parseBid("0")).toBeNull();
    expect(parseBid("-5")).toBeNull();
    expect(parseBid("1.5")).toBeNull();
    expect(parseBid("")).toBeNull();
  });
});
