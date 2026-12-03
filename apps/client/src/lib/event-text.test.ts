import { describe, expect, it } from "vitest";
import { testbrett } from "@kapitalist/engine/board-data";
import type { GameEventMessage } from "@kapitalist/shared";
import { eventText } from "./event-text.js";

const names: Record<string, string> = { a: "Anna", b: "Ben", c: "Cara" };
const ctx = { name: (id: string) => names[id] ?? "?", board: testbrett };
const t = (e: GameEventMessage) => eventText(e, ctx);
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
    expect(t({ type: "buildingSold", playerId: "b", square: 1, level: 2, refund: 25 })).toBe(
      `Ben verkauft ein Haus auf ${sq1} (+25 K$).`,
    );
    expect(t({ type: "mortgageTaken", playerId: "a", square: 1, amount: 50 })).toBe(
      `Anna nimmt eine Hypothek auf ${sq1} auf (+50 K$).`,
    );
    expect(t({ type: "mortgageRedeemed", playerId: "a", square: 1, amount: 55 })).toBe(
      `Anna löst die Hypothek auf ${sq1} ein (55 K$).`,
    );
    expect(t({ type: "mortgageInterestPaid", playerId: "a", square: 1, amount: 5 })).toBe(
      `Anna zahlt 5 K$ Hypothekszinsen für ${sq1}.`,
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
    expect(t({ type: "debtPaid", playerId: "c", creditors: [{ playerId: "a", amount: 20 }] })).toBe(
      "Cara hat die Schulden bei Anna bezahlt.",
    );
  });
  it("texts bankruptcy", () => {
    const base = { type: "bankrupt", playerId: "b", money: 0, buildingSale: 0, toBank: 0 } as const;
    expect(t({ ...base, creditorIds: ["a"] })).toBe("Ben ist bankrott; Anna übernimmt den Besitz.");
    expect(t({ ...base, creditorIds: [] })).toBe("Ben ist bankrott; der Besitz geht an die Bank.");
    expect(t({ ...base, creditorIds: ["a", "c"] })).toBe(
      "Ben ist bankrott; Anna und Cara teilen sich den Besitz.",
    );
  });
  it("falls back to Feld <n> without a board", () => {
    expect(
      eventText(
        { type: "propertyBought", playerId: "a", square: 3, price: 10 },
        { name: ctx.name },
      ),
    ).toBe("Anna kauft Feld 3 für 10 K$.");
  });
});
