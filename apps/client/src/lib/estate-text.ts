// German texts for the property and debt panels. Formatting only: all amounts come from the view.
import type { GameViewMessage } from "@kapitalist/shared";
import { formatMoney } from "./money.js";

type Debt = GameViewMessage["debts"][number];

/** Building level 0..5 as text; level 5 is the hotel. */
export function levelText(level: number): string {
  if (level <= 0) return "unbebaut";
  if (level >= 5) return "Hotel";
  return level === 1 ? "1 Haus" : `${level} Häuser`;
}

export const buildLabel = (cost: number): string => `Bauen (${formatMoney(cost)})`;
export const sellLabel = (amount: number): string => `Verkaufen (+${formatMoney(amount)})`;
export const mortgageLabel = (amount: number): string => `Hypothek (+${formatMoney(amount)})`;
export const redeemLabel = (amount: number): string => `Einlösen (${formatMoney(amount)})`;
export const INTEREST_DUE_TEXT = "Zinsen offen";
export const MORTGAGED_TEXT = "Hypothek";

/** "Hypothek, Zinsen offen" style status line for a square, or "" when nothing applies. */
export function statusText(level: number, mortgaged: boolean, interestDue: boolean): string {
  const parts = [levelText(level)];
  if (mortgaged) parts.push(MORTGAGED_TEXT);
  if (interestDue) parts.push(INTEREST_DUE_TEXT);
  return parts.join(", ");
}

const reasonTexts: Record<Debt["reason"], string> = {
  rent: "Miete",
  jailFee: "Gefängnisgebühr",
  card: "Karte",
  tax: "Steuer",
};

export function reasonText(reason: Debt["reason"]): string {
  return reasonTexts[reason];
}

/** "Anna schuldet Ben 120 K$ und der Bank 30 K$ (Miete)". */
export function debtText(debt: Debt, name: (id: string) => string): string {
  const parts = debt.creditors.map(
    (c) => `${c.playerId === null ? "der Bank" : name(c.playerId)} ${formatMoney(c.amount)}`,
  );
  const list =
    parts.length <= 1
      ? (parts[0] ?? "nichts")
      : `${parts.slice(0, -1).join(", ")} und ${parts[parts.length - 1]}`;
  return `${name(debt.debtorId)} schuldet ${list} (${reasonText(debt.reason)})`;
}
