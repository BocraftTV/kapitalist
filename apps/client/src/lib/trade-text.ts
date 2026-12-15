// German texts and small helpers for trading. Formatting only: no rule logic, every amount comes from the view.
import type { BoardDefinition } from "@kapitalist/engine/board-data";
import type {
  ActionMessage,
  GameViewMessage,
  TradeSideMessage,
  TradeViewMessage,
} from "@kapitalist/shared";
import { formatMoney } from "./money.js";

export const TRADE_LABELS = {
  open: "Handeln",
  accept: "Annehmen",
  decline: "Ablehnen",
  withdraw: "Zurückziehen",
  send: "Angebot senden",
} as const;

/** Upper bound of the money field; the server schema enforces the same limit. */
export const MAX_TRADE_MONEY = 1_000_000;

function joinParts(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? "";
  return `${parts.slice(0, -1).join(", ")} und ${parts[parts.length - 1]}`;
}

function squareLabel(board: BoardDefinition | undefined, id: string): string {
  return board?.squares.find((s) => s.id === id)?.name ?? id;
}

/** "Gerbergasse, Anleger Süd, 100 K$ und 1 Freibrief"; an empty side reads "nichts". */
export function tradeSideText(side: TradeSideMessage, board?: BoardDefinition): string {
  const parts = side.squares.map((id) => squareLabel(board, id));
  if (side.money > 0) parts.push(formatMoney(side.money));
  if (side.jailCards > 0) {
    parts.push(side.jailCards === 1 ? "1 Freibrief" : `${side.jailCards} Freibriefe`);
  }
  return parts.length === 0 ? "nichts" : joinParts(parts);
}

/** Lines of an open offer from the viewer's point of view: title, gives, wants, optional interest lines. */
export function tradeOfferLines(
  trade: TradeViewMessage,
  board: BoardDefinition | undefined,
  playerName: (id: string) => string,
  me: string,
): string[] {
  const from = playerName(trade.fromId);
  const to = playerName(trade.toId);
  const offer = tradeSideText(trade.offer, board);
  const request = tradeSideText(trade.request, board);
  const lines: string[] = [];
  if (me === trade.fromId) {
    lines.push(`Dein Angebot an ${to}`, `Du gibst: ${offer}`, `Du möchtest: ${request}`);
  } else if (me === trade.toId) {
    lines.push(`${from} macht dir ein Angebot`, `Du erhältst: ${offer}`, `Du gibst: ${request}`);
  } else {
    lines.push(
      `${from} bietet ${to} einen Handel an`,
      `${from} gibt: ${offer}`,
      `${to} gibt: ${request}`,
    );
  }
  const who = (id: string) => (id === me ? "Du zahlst" : `${playerName(id)} zahlt`);
  if (trade.interest.from > 0) {
    lines.push(`${who(trade.fromId)} ${formatMoney(trade.interest.from)} Hypothekenzinsen.`);
  }
  if (trade.interest.to > 0) {
    lines.push(`${who(trade.toId)} ${formatMoney(trade.interest.to)} Hypothekenzinsen.`);
  }
  return lines;
}

/** Tradeable square IDs owned by `ownerId`, in board order (the view's order). */
export function tradeableOf(game: GameViewMessage, ownerId: string): string[] {
  return game.tradeable.filter((id) => game.owners[id] === ownerId);
}

/** "" -> 0; digits only, at most 1.000.000; anything else null. */
export function parseTradeMoney(input: string): number | null {
  const text = input.trim();
  if (text === "") return 0;
  if (!/^\d+$/.test(text)) return null;
  const value = Number(text);
  return Number.isSafeInteger(value) && value <= MAX_TRADE_MONEY ? value : null;
}

/** Adds the ID when missing, removes it when present; returns a new list. */
export function toggleSquare(list: readonly string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

function normalizeSide(side: TradeSideMessage, board: BoardDefinition): TradeSideMessage {
  const unique = new Set(side.squares);
  const order = (id: string) => {
    const i = board.squares.findIndex((s) => s.id === id);
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const squares = [...unique].sort((a, b) => order(a) - order(b));
  return { money: side.money, squares, jailCards: side.jailCards };
}

/** The proposeTrade message; squares in board order, no duplicates. */
export function buildProposal(
  partnerId: string,
  offer: TradeSideMessage,
  request: TradeSideMessage,
  board: BoardDefinition,
): Extract<ActionMessage, { type: "proposeTrade" }> {
  return {
    type: "proposeTrade",
    partnerId,
    offer: normalizeSide(offer, board),
    request: normalizeSide(request, board),
  };
}
