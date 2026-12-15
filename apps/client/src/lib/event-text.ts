// German texts of the event log. Formatting only: every amount comes from the event.
import type { BoardDefinition } from "@kapitalist/engine/board-data";
import type { CardEffectMessage, GameEventMessage } from "@kapitalist/shared";
import { squareName } from "./game-text.js";
import { formatMoney } from "./money.js";
import { tradeSideText } from "./trade-text.js";

export interface EventTextContext {
  name: (id: string) => string;
  board?: BoardDefinition;
}

type Creditors = Extract<GameEventMessage, { type: "debtStarted" }>["creditors"];

function bankruptcyEndsGame(followingEvents: readonly GameEventMessage[]): boolean {
  for (const event of followingEvents) {
    if (event.type === "gameEnded") return true;
    if (event.type !== "bankrupt") return false;
  }
  return false;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? "";
  return `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]}`;
}

/** "Anna 20 K$ und Ben 30 K$", or "Anna und Ben je 20 K$" when all amounts are equal. */
function creditorsText(creditors: Creditors, name: (id: string) => string): string {
  const who = (c: Creditors[number]) => (c.playerId === null ? "der Bank" : name(c.playerId));
  const first = creditors[0];
  if (!first) return "";
  if (creditors.length > 1 && creditors.every((c) => c.amount === first.amount)) {
    return `${joinNames(creditors.map(who))} je ${formatMoney(first.amount)}`;
  }
  return joinNames(creditors.map((c) => `${who(c)} ${formatMoney(c.amount)}`));
}

/** One German line describing what a card does. Amounts come from the effect. */
export function cardEffectText(effect: CardEffectMessage, board?: BoardDefinition): string {
  switch (effect.type) {
    case "moveTo": {
      const index = board?.squares.findIndex((s) => s.id === effect.squareId) ?? -1;
      return index >= 0 && board
        ? `Zieh zu ${squareName(board, index)}.`
        : "Zieh zu einem anderen Feld.";
    }
    case "moveBy":
      return effect.steps >= 0
        ? `Zieh ${effect.steps} ${effect.steps === 1 ? "Feld" : "Felder"} vor.`
        : `Zieh ${-effect.steps} ${effect.steps === -1 ? "Feld" : "Felder"} zurück.`;
    case "receive":
      return `Du erhältst ${formatMoney(effect.amount)}.`;
    case "pay":
      return `Du zahlst ${formatMoney(effect.amount)}.`;
    case "payPerBuilding":
      return `Du zahlst ${formatMoney(effect.perHouse)} pro Haus und ${formatMoney(effect.perHotel)} pro Hotel.`;
    case "goToJail":
      return "Du gehst ins Gefängnis.";
    case "jailFree":
      return "Du erhältst einen Freibrief fürs Gefängnis.";
    case "payEachPlayer":
      return `Du zahlst jedem Mitspieler ${formatMoney(effect.amount)}.`;
    case "collectFromEachPlayer":
      return `Jeder Mitspieler zahlt dir ${formatMoney(effect.amount)}.`;
    case "moveToNearest":
      return effect.kind === "ferry"
        ? "Rück vor zum nächsten Anleger."
        : "Rück vor zum nächsten Werk.";
  }
}

/** One log line for an event, or null when the event has no text. */
export function eventText(
  event: GameEventMessage,
  ctx: EventTextContext,
  followingEvents: readonly GameEventMessage[] = [],
): string | null {
  const n = ctx.name;
  const sq = (i: number) => (ctx.board ? squareName(ctx.board, i) : `Feld ${i}`);
  switch (event.type) {
    case "gameStarted":
      return `Die Partie beginnt, ${n(event.firstPlayerId)} fängt an.`;
    case "turnStarted":
      return `${n(event.playerId)} ist am Zug.`;
    case "diceRolled":
      return `${n(event.playerId)} würfelt ${event.dice[0]} + ${event.dice[1]} = ${event.total}.`;
    case "passedStart":
      return `${n(event.playerId)} zieht über Los und erhält ${formatMoney(event.amount)}.`;
    case "propertyOffered":
      return `${n(event.playerId)} kann ${sq(event.square)} für ${formatMoney(event.price)} kaufen.`;
    case "propertyBought":
      return `${n(event.playerId)} kauft ${sq(event.square)} für ${formatMoney(event.price)}.`;
    case "propertyDeclined":
      return `${n(event.playerId)} kauft ${sq(event.square)} nicht.`;
    case "offerLapsed":
      return `Das Angebot für ${sq(event.square)} an ${n(event.playerId)} verfällt.`;
    case "rentPaid":
      return `${n(event.playerId)} zahlt ${n(event.ownerId)} ${formatMoney(event.amount)} Miete für ${sq(event.square)}.`;
    case "taxPaid":
      return event.toPot
        ? `${n(event.playerId)} zahlt ${sq(event.square)}: ${formatMoney(event.amount)} in den Topf.`
        : `${n(event.playerId)} zahlt ${sq(event.square)}: ${formatMoney(event.amount)} an die Bank.`;
    case "potWon":
      return `${n(event.playerId)} landet auf ${sq(event.square)} und gewinnt den Topf: ${formatMoney(event.amount)}.`;
    case "ferryRent":
      return event.multiplier <= 1
        ? null
        : `Miete für ${sq(event.square)}: ${event.multiplier} × ${formatMoney(event.baseRent)} = ${formatMoney(event.amount)}.`;
    case "utilityRent":
      return `Miete für ${sq(event.square)}: Augensumme ${event.total} × ${event.multiplier} = ${formatMoney(event.amount)}.`;
    case "utilityDiceRolled":
      return `${n(event.playerId)} würfelt für das Werk neu: ${event.dice[0]} + ${event.dice[1]} = ${event.total}.`;
    case "rentWaived":
      return `${n(event.ownerId)} erlässt ${n(event.playerId)} die Miete für ${sq(event.square)}.`;
    case "sentToJail":
      return `${n(event.playerId)} kommt ins Gefängnis.`;
    case "jailFeePaid":
      if (event.toPot) {
        return event.forced
          ? `${n(event.playerId)} zahlt ${formatMoney(event.amount)} in den Topf und kommt frei.`
          : `${n(event.playerId)} kauft sich für ${formatMoney(event.amount)} frei; das Geld geht in den Topf.`;
      }
      return event.forced
        ? `${n(event.playerId)} zahlt ${formatMoney(event.amount)} und kommt frei.`
        : `${n(event.playerId)} kauft sich für ${formatMoney(event.amount)} frei.`;
    case "jailEscaped":
      return `${n(event.playerId)} kommt aus dem Gefängnis frei.`;
    case "jailRollFailed":
      return `${n(event.playerId)} würfelt keinen Pasch (Fehlversuch ${event.attempts}).`;
    case "bankrupt": {
      const head = `${n(event.playerId)} ist bankrott`;
      if (event.heirId !== null) return `${head}; ${n(event.heirId)} übernimmt den Besitz.`;
      const recipients =
        event.creditorIds.length === 0 ? "die Bank" : joinNames(event.creditorIds.map(n));
      const propertyOutcome = bankruptcyEndsGame(followingEvents)
        ? "die Grundstücke werden nicht mehr versteigert, da die Partie endet."
        : "die Grundstücke werden versteigert.";
      return `${head}; das Geld geht an ${recipients}, ${propertyOutcome}`;
    }
    case "buildingBought":
      return `${n(event.playerId)} baut ${event.level === 5 ? "ein Hotel" : "ein Haus"} auf ${sq(event.square)} (${formatMoney(event.cost)}).`;
    case "buildingSold": {
      const gain = `(+${formatMoney(event.refund)})`;
      if (event.from === 5 && event.level === 0) {
        return `${n(event.playerId)} verkauft das Hotel auf ${sq(event.square)} ganz an die Bank ${gain}.`;
      }
      const count = event.from - event.level;
      const what = event.from === 5 ? "ein Hotel" : count === 1 ? "ein Haus" : `${count} Häuser`;
      return `${n(event.playerId)} verkauft ${what} auf ${sq(event.square)} ${gain}.`;
    }
    case "mortgageTaken":
      return `${n(event.playerId)} nimmt eine Hypothek auf ${sq(event.square)} auf (+${formatMoney(event.amount)}).`;
    case "mortgageRedeemed":
      return `${n(event.playerId)} löst die Hypothek auf ${sq(event.square)} ein (${formatMoney(event.amount)}).`;
    case "mortgageInterestPaid":
      return `${n(event.playerId)} zahlt ${formatMoney(event.amount)} Hypothekenzinsen für ${sq(event.square)}.`;
    case "mortgageInterestDeferred":
      return `${n(event.playerId)} schiebt die Zinsen für ${sq(event.square)} auf.`;
    case "debtStarted":
      return `${n(event.playerId)} schuldet ${creditorsText(event.creditors, n)}.`;
    case "debtPaid":
      if (event.toPot)
        return `${n(event.playerId)} hat die Schulden bezahlt; das Geld geht in den Topf.`;
      return `${n(event.playerId)} hat die Schulden bei ${joinNames(event.creditors.map((c) => (c.playerId === null ? "der Bank" : n(c.playerId))))} bezahlt.`;
    case "cardDrawn":
      return `${n(event.playerId)} zieht eine Karte: ${cardEffectText(event.effect, ctx.board)}`;
    case "deckShuffled":
      return "Der Kartenstapel wird neu gemischt.";
    case "cardReceived":
      return `${n(event.playerId)} erhält ${formatMoney(event.amount)} von der Bank.`;
    case "cardPaid":
      return event.creditorId === null
        ? `${n(event.playerId)} zahlt ${formatMoney(event.amount)} an die Bank.`
        : `${n(event.playerId)} zahlt ${n(event.creditorId)} ${formatMoney(event.amount)}.`;
    case "jailCardKept":
      return `${n(event.playerId)} behält den Freibrief fürs Gefängnis.`;
    case "jailCardUsed":
      return `${n(event.playerId)} setzt den Freibrief ein und kommt frei.`;
    case "auctionStarted":
      return event.reason === "bankruptcy"
        ? `${sq(event.square)} wird nach dem Bankrott versteigert.`
        : `${sq(event.square)} wird versteigert.`;
    case "bidPlaced":
      return `${n(event.playerId)} bietet ${formatMoney(event.amount)}.`;
    case "auctionPassed":
      return event.auto
        ? `${n(event.playerId)} scheidet aus der Versteigerung aus.`
        : `${n(event.playerId)} passt.`;
    case "auctionWon":
      return `${n(event.playerId)} ersteigert ${sq(event.square)} für ${formatMoney(event.amount)}.`;
    case "auctionEnded":
      return event.reason === "noBids"
        ? `Niemand bietet: ${sq(event.square)} bleibt frei.`
        : `Die Versteigerung von ${sq(event.square)} wird abgebrochen.`;
    case "turnEnded":
      return `${n(event.playerId)} beendet den Zug.`;
    case "turnSkipped":
      return `${n(event.playerId)} wird übersprungen.`;
    case "tradeProposed":
      return `${n(event.playerId)} bietet ${n(event.partnerId)} ${tradeSideText(event.offer, ctx.board)} und möchte dafür ${tradeSideText(event.request, ctx.board)}.`;
    case "tradeAccepted":
      return `${n(event.playerId)} nimmt das Angebot von ${n(event.partnerId)} an: ${tradeSideText(event.offer, ctx.board)} gegen ${tradeSideText(event.request, ctx.board)}.`;
    case "tradeDeclined":
      return `${n(event.playerId)} lehnt das Angebot von ${n(event.partnerId)} ab.`;
    case "tradeWithdrawn":
      return `${n(event.playerId)} zieht das Angebot an ${n(event.partnerId)} zurück.`;
    case "tradeLapsed":
      switch (event.reason) {
        case "invalid":
          return `Das Angebot von ${n(event.playerId)} an ${n(event.partnerId)} ist nicht mehr gültig und verfällt.`;
        case "skipped":
          return `Das Angebot von ${n(event.playerId)} an ${n(event.partnerId)} wird vom Spielleiter beendet.`;
        case "removed":
          return `Das Angebot von ${n(event.playerId)} an ${n(event.partnerId)} verfällt, weil ein Spieler entfernt wurde.`;
        case "bankrupt":
          return `Das Angebot von ${n(event.playerId)} an ${n(event.partnerId)} verfällt wegen eines Bankrotts.`;
      }
      return null;
    case "playerRemoved":
      return `${n(event.playerId)} wurde aus der Partie entfernt.`;
    case "gameEnded":
      return event.winnerIds.length === 0
        ? "Die Partie ist beendet."
        : `Die Partie ist beendet: ${joinNames(event.winnerIds.map(n))} gewinnt.`;
    default: {
      const _exhaustive: never = event;
      return null;
    }
  }
}
