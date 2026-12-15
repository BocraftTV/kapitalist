import type { GameViewMessage } from "@kapitalist/shared";
import { formatMoney } from "./money.js";

export type AuctionReason = "declined" | "bankruptcy";

/** Keeps the newest auction-start sequence even after that event leaves the bounded log. */
export function auctionStartSequence(
  log: GameViewMessage["log"],
  previousSequence: number | null,
): number | null {
  for (let i = log.length - 1; i >= 0; i--) {
    const entry = log[i];
    if (entry?.event.type === "auctionStarted") {
      return previousSequence === null || entry.seq > previousSequence
        ? entry.seq
        : previousSequence;
    }
  }
  return previousSequence;
}

/** The reason of the running auction: the newest `auctionStarted` entry of the log (default: declined). */
export function auctionReason(log: GameViewMessage["log"]): AuctionReason {
  for (let i = log.length - 1; i >= 0; i--) {
    const event = log[i]?.event;
    if (event?.type === "auctionStarted") return event.reason;
  }
  return "declined";
}

export function auctionTitle(squareName: string, reason: AuctionReason): string {
  return reason === "bankruptcy" ? `Insolvenz-Auktion: ${squareName}` : `Auktion: ${squareName}`;
}

export function highBidText(highBid: number, bidderName: string | null): string {
  if (highBid <= 0 || bidderName === null) return "Noch kein Gebot";
  return `Höchstgebot: ${formatMoney(highBid)} von ${bidderName}`;
}

export function auctionTurnText(bidderName: string, mine: boolean): string {
  return mine ? "Du bist mit Bieten dran" : `${bidderName} ist mit Bieten dran`;
}

export function queuedText(count: number): string {
  if (count <= 0) return "";
  return count === 1
    ? "Noch 1 Grundstück in der Warteschlange"
    : `Noch ${count} Grundstücke in der Warteschlange`;
}

export function minBidLabel(minBid: number): string {
  return `Mindestgebot ${formatMoney(minBid)}`;
}

/** Quick-bid shortcuts above the minimum bid; client-side convenience, not rule values. */
export const QUICK_BID_STEPS = [50, 100] as const;

/** The quick bids for the current minimum, each marked whether the bidder's money covers it. */
export function quickBids(
  minBid: number,
  money: number,
): { step: number; amount: number; affordable: boolean }[] {
  return QUICK_BID_STEPS.map((step) => ({
    step,
    amount: minBid + step,
    affordable: minBid + step <= money,
  }));
}

/** Parses the bid field: digits only, positive integer; otherwise null. */
export function parseBid(input: string): number | null {
  const trimmed = input.trim();
  if (!/^\d{1,7}$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return value > 0 ? value : null;
}

export function bidHint(hasBidderRights: boolean): string {
  return hasBidderRights ? "" : "Du bist nicht am Zug";
}

export function declineHint(): string {
  return "Wer ablehnt, startet eine Auktion für alle.";
}

export function jailCardText(count: number): string {
  return count === 1 ? "1 Freibrief" : `${count} Freibriefe`;
}
