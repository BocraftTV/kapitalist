import { describe, expect, it } from "vitest";
import { testbrett } from "@kapitalist/engine/board-data";
import type { GameEventMessage } from "@kapitalist/shared";
import { cardEffectText, eventText } from "./event-text.js";

const names: Record<string, string> = { a: "Anna", b: "Ben", c: "Cara" };
const ctx = { name: (id: string) => names[id] ?? "?", board: testbrett };
const t = (e: GameEventMessage, followingEvents: readonly GameEventMessage[] = []) =>
  eventText(e, ctx, followingEvents);
const sq1 = testbrett.squares[1]!.name;

describe("eventText", () => {
  it("texts the Phase-2 events", () => {
    expect(t({ type: "gameStarted", firstPlayerId: "a" })).toBe(
      "Die Partie beginnt, Anna fängt an.",
    );
    expect(t({ type: "turnStarted", playerId: "b", turn: 2 })).toBe("Ben ist am Zug.");
    expect(t({ type: "diceRolled", playerId: "a", dice: [3, 4], total: 7, from: 0, to: 7 })).toBe(
      "Anna würfelt 3 + 4 = 7.",
    );
    expect(t({ type: "passedStart", playerId: "a", amount: 2000 })).toBe(
      "Anna zieht über Los und erhält 2.000 K$.",
    );
    expect(t({ type: "propertyBought", playerId: "a", square: 1, price: 100 })).toBe(
      `Anna kauft ${sq1} für 100 K$.`,
    );
    expect(t({ type: "rentPaid", playerId: "a", ownerId: "b", square: 1, amount: 120 })).toBe(
      `Anna zahlt Ben 120 K$ Miete für ${sq1}.`,
    );
    expect(t({ type: "turnEnded", playerId: "a", turn: 1 })).toBe("Anna beendet den Zug.");
    expect(t({ type: "gameEnded", winnerIds: ["a"] })).toBe(
      "Die Partie ist beendet: Anna gewinnt.",
    );
  });
  it("texts buildings and mortgages", () => {
    expect(t({ type: "buildingBought", playerId: "b", square: 1, level: 1, cost: 50 })).toBe(
      `Ben baut ein Haus auf ${sq1} (50 K$).`,
    );
    expect(t({ type: "buildingBought", playerId: "b", square: 1, level: 5, cost: 50 })).toBe(
      `Ben baut ein Hotel auf ${sq1} (50 K$).`,
    );
    expect(
      t({ type: "buildingSold", playerId: "b", square: 1, from: 3, level: 2, refund: 25 }),
    ).toBe(`Ben verkauft ein Haus auf ${sq1} (+25 K$).`);
    expect(
      t({ type: "buildingSold", playerId: "b", square: 1, from: 5, level: 4, refund: 25 }),
    ).toBe(`Ben verkauft ein Hotel auf ${sq1} (+25 K$).`);
    expect(
      t({ type: "buildingSold", playerId: "b", square: 1, from: 5, level: 0, refund: 125 }),
    ).toBe(`Ben verkauft das Hotel auf ${sq1} ganz an die Bank (+125 K$).`);
    expect(
      t({ type: "buildingSold", playerId: "b", square: 1, from: 3, level: 0, refund: 75 }),
    ).toBe(`Ben verkauft 3 Häuser auf ${sq1} (+75 K$).`);
    expect(t({ type: "mortgageTaken", playerId: "a", square: 1, amount: 50 })).toBe(
      `Anna nimmt eine Hypothek auf ${sq1} auf (+50 K$).`,
    );
    expect(t({ type: "mortgageRedeemed", playerId: "a", square: 1, amount: 55 })).toBe(
      `Anna löst die Hypothek auf ${sq1} ein (55 K$).`,
    );
    expect(t({ type: "mortgageInterestPaid", playerId: "a", square: 1, amount: 5 })).toBe(
      `Anna zahlt 5 K$ Hypothekenzinsen für ${sq1}.`,
    );
    expect(t({ type: "mortgageInterestDeferred", playerId: "a", square: 1 })).toBe(
      `Anna schiebt die Zinsen für ${sq1} auf.`,
    );
    expect(t({ type: "rentWaived", playerId: "a", ownerId: "b", square: 1 })).toBe(
      `Ben erlässt Anna die Miete für ${sq1}.`,
    );
  });
  it("texts debts", () => {
    expect(
      t({
        type: "debtStarted",
        playerId: "c",
        reason: "rent",
        creditors: [
          { playerId: "a", amount: 20 },
          { playerId: "b", amount: 20 },
        ],
      }),
    ).toBe("Cara schuldet Anna und Ben je 20 K$.");
    expect(
      t({
        type: "debtStarted",
        playerId: "c",
        reason: "card",
        creditors: [
          { playerId: "a", amount: 20 },
          { playerId: null, amount: 30 },
        ],
      }),
    ).toBe("Cara schuldet Anna 20 K$ und der Bank 30 K$.");
    expect(
      t({
        type: "debtPaid",
        playerId: "c",
        creditors: [{ playerId: "a", amount: 20 }],
        toPot: false,
      }),
    ).toBe("Cara hat die Schulden bei Anna bezahlt.");
  });
  it("texts bankruptcy", () => {
    const base = { type: "bankrupt", playerId: "b", money: 0, buildingSale: 0, toBank: 0 } as const;
    expect(t({ ...base, creditorIds: ["a"], heirId: "a" })).toBe(
      "Ben ist bankrott; Anna übernimmt den Besitz.",
    );
    expect(t({ ...base, creditorIds: ["a"], heirId: null })).toBe(
      "Ben ist bankrott; das Geld geht an Anna, die Grundstücke werden versteigert.",
    );
    expect(t({ ...base, creditorIds: [], heirId: null })).toBe(
      "Ben ist bankrott; das Geld geht an die Bank, die Grundstücke werden versteigert.",
    );
    expect(t({ ...base, creditorIds: ["a", "c"], heirId: null })).toBe(
      "Ben ist bankrott; das Geld geht an Anna und Cara, die Grundstücke werden versteigert.",
    );
    expect(
      t({ ...base, creditorIds: ["a"], heirId: null }, [{ type: "gameEnded", winnerIds: ["a"] }]),
    ).toBe(
      "Ben ist bankrott; das Geld geht an Anna, die Grundstücke werden nicht mehr versteigert, da die Partie endet.",
    );
    expect(
      t({ ...base, creditorIds: ["a"], heirId: null }, [
        { type: "turnStarted", playerId: "a", turn: 2 },
        { type: "gameEnded", winnerIds: ["a"] },
      ]),
    ).toBe("Ben ist bankrott; das Geld geht an Anna, die Grundstücke werden versteigert.");
  });
  it("falls back to Feld <n> without a board", () => {
    expect(
      eventText(
        { type: "propertyBought", playerId: "a", square: 3, price: 10 },
        { name: ctx.name },
      ),
    ).toBe("Anna kauft Feld 3 für 10 K$.");
  });
  it("texts cards and auctions", () => {
    const base = { playerId: "a", deckId: "d", cardId: "c" };
    expect(t({ type: "cardDrawn", ...base, effect: { type: "payEachPlayer", amount: 10 } })).toBe(
      "Anna zieht eine Karte: Du zahlst jedem Mitspieler 10 K$.",
    );
    expect(
      t({ type: "cardDrawn", ...base, effect: { type: "collectFromEachPlayer", amount: 10 } }),
    ).toBe("Anna zieht eine Karte: Jeder Mitspieler zahlt dir 10 K$.");
    expect(t({ type: "deckShuffled", deckId: "d" })).toBe("Der Kartenstapel wird neu gemischt.");
    expect(t({ type: "cardReceived", playerId: "a", amount: 50 })).toBe(
      "Anna erhält 50 K$ von der Bank.",
    );
    expect(t({ type: "cardPaid", playerId: "a", creditorId: null, amount: 50 })).toBe(
      "Anna zahlt 50 K$ an die Bank.",
    );
    expect(t({ type: "cardPaid", playerId: "a", creditorId: "b", amount: 50 })).toBe(
      "Anna zahlt Ben 50 K$.",
    );
    expect(t({ type: "jailCardKept", playerId: "a", cardId: "c" })).toBe(
      "Anna behält den Freibrief fürs Gefängnis.",
    );
    expect(t({ type: "jailCardUsed", playerId: "a", cardId: "c" })).toBe(
      "Anna setzt den Freibrief ein und kommt frei.",
    );
    expect(t({ type: "auctionStarted", square: 1, reason: "declined" })).toBe(
      `${sq1} wird versteigert.`,
    );
    expect(t({ type: "auctionStarted", square: 1, reason: "bankruptcy" })).toBe(
      `${sq1} wird nach dem Bankrott versteigert.`,
    );
    expect(t({ type: "bidPlaced", playerId: "b", amount: 30 })).toBe("Ben bietet 30 K$.");
    expect(t({ type: "auctionPassed", playerId: "b", auto: false })).toBe("Ben passt.");
    expect(t({ type: "auctionPassed", playerId: "b", auto: true })).toBe(
      "Ben scheidet aus der Versteigerung aus.",
    );
    expect(t({ type: "auctionWon", playerId: "b", square: 1, amount: 30 })).toBe(
      `Ben ersteigert ${sq1} für 30 K$.`,
    );
    expect(t({ type: "auctionEnded", square: 1, reason: "noBids" })).toBe(
      `Niemand bietet: ${sq1} bleibt frei.`,
    );
    expect(t({ type: "auctionEnded", square: 1, reason: "cancelled" })).toBe(
      `Die Versteigerung von ${sq1} wird abgebrochen.`,
    );
  });
  it("texts tax and the ferry and utility rents", () => {
    expect(t({ type: "taxPaid", playerId: "a", square: 1, amount: 100, toPot: false })).toBe(
      `Anna zahlt ${sq1}: 100 K$ an die Bank.`,
    );
    expect(t({ type: "taxPaid", playerId: "a", square: 1, amount: 100, toPot: true })).toBe(
      `Anna zahlt ${sq1}: 100 K$ in den Topf.`,
    );
    const ferry = {
      type: "ferryRent",
      playerId: "a",
      ownerId: "b",
      square: 1,
      owned: 2,
      baseRent: 50,
      multiplier: 1,
      amount: 50,
    } as const;
    expect(t(ferry)).toBeNull();
    expect(t({ ...ferry, multiplier: 2, amount: 100 })).toBe(
      `Miete für ${sq1}: 2 × 50 K$ = 100 K$.`,
    );
    expect(
      t({
        type: "utilityRent",
        playerId: "a",
        ownerId: "b",
        square: 1,
        total: 7,
        multiplier: 10,
        amount: 70,
      }),
    ).toBe(`Miete für ${sq1}: Augensumme 7 × 10 = 70 K$.`);
    expect(t({ type: "utilityDiceRolled", playerId: "a", dice: [3, 4], total: 7 })).toBe(
      "Anna würfelt für das Werk neu: 3 + 4 = 7.",
    );
  });
  it("texts every card effect", () => {
    expect(cardEffectText({ type: "moveBy", steps: -3 })).toBe("Zieh 3 Felder zurück.");
    expect(cardEffectText({ type: "moveBy", steps: 1 })).toBe("Zieh 1 Feld vor.");
    expect(cardEffectText({ type: "moveTo", squareId: testbrett.squares[1]!.id }, testbrett)).toBe(
      `Zieh zu ${sq1}.`,
    );
    expect(cardEffectText({ type: "moveTo", squareId: "x" })).toBe("Zieh zu einem anderen Feld.");
    expect(cardEffectText({ type: "receive", amount: 5 })).toBe("Du erhältst 5 K$.");
    expect(cardEffectText({ type: "pay", amount: 5 })).toBe("Du zahlst 5 K$.");
    expect(cardEffectText({ type: "payPerBuilding", perHouse: 4, perHotel: 11 })).toBe(
      "Du zahlst 4 K$ pro Haus und 11 K$ pro Hotel.",
    );
    expect(cardEffectText({ type: "goToJail" })).toBe("Du gehst ins Gefängnis.");
    expect(cardEffectText({ type: "moveToNearest", kind: "ferry" })).toBe(
      "Rück vor zum nächsten Anleger.",
    );
    expect(cardEffectText({ type: "moveToNearest", kind: "utility" })).toBe(
      "Rück vor zum nächsten Werk.",
    );
    expect(cardEffectText({ type: "jailFree" })).toBe(
      "Du erhältst einen Freibrief fürs Gefängnis.",
    );
  });
  it("texts the trade events", () => {
    const offer = { money: 100, squares: [testbrett.squares[1]!.id], jailCards: 0 };
    const none = { money: 0, squares: [], jailCards: 1 };
    expect(
      t({ type: "tradeProposed", tradeId: 1, playerId: "a", partnerId: "b", offer, request: none }),
    ).toBe(`Anna bietet Ben ${sq1} und 100 K$ und möchte dafür 1 Freibrief.`);
    expect(
      t({ type: "tradeAccepted", tradeId: 1, playerId: "b", partnerId: "a", offer, request: none }),
    ).toBe(`Ben nimmt das Angebot von Anna an: ${sq1} und 100 K$ gegen 1 Freibrief.`);
    expect(t({ type: "tradeDeclined", tradeId: 1, playerId: "b", partnerId: "a" })).toBe(
      "Ben lehnt das Angebot von Anna ab.",
    );
    expect(t({ type: "tradeWithdrawn", tradeId: 1, playerId: "a", partnerId: "b" })).toBe(
      "Anna zieht das Angebot an Ben zurück.",
    );
    for (const reason of ["invalid", "skipped", "removed", "bankrupt"] as const) {
      const text = t({ type: "tradeLapsed", tradeId: 1, playerId: "a", partnerId: "b", reason });
      expect(text).toContain("Anna");
      expect(text).toContain("Ben");
    }
  });

  it("texts the pot events", () => {
    expect(t({ type: "potWon", playerId: "a", square: 1, amount: 250 })).toBe(
      `Anna landet auf ${sq1} und gewinnt den Topf: 250 K$.`,
    );
    expect(t({ type: "jailFeePaid", playerId: "a", amount: 50, forced: true, toPot: true })).toBe(
      "Anna zahlt 50 K$ in den Topf und kommt frei.",
    );
    expect(t({ type: "jailFeePaid", playerId: "a", amount: 50, forced: false, toPot: true })).toBe(
      "Anna kauft sich für 50 K$ frei; das Geld geht in den Topf.",
    );
    expect(t({ type: "jailFeePaid", playerId: "a", amount: 50, forced: false, toPot: false })).toBe(
      "Anna kauft sich für 50 K$ frei.",
    );
    expect(
      t({
        type: "debtPaid",
        playerId: "a",
        creditors: [{ playerId: null, amount: 5 }],
        toPot: true,
      }),
    ).toBe("Anna hat die Schulden bezahlt; das Geld geht in den Topf.");
  });
});
