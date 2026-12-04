import { describe, expect, it } from "vitest";
import { getBoard } from "@kapitalist/engine/board-data";
import {
  finishedText,
  jailNotice,
  offerText,
  rollText,
  spectatorText,
  squareName,
  turnText,
  winnersText,
} from "./game-text.js";

const board = getBoard("testbrett")!;

describe("game text", () => {
  it("says the game is over", () => {
    expect(finishedText()).toBe("Spiel beendet");
  });

  it("names squares", () => {
    expect(squareName(board, 0)).toBe("Start");
    expect(squareName(board, 3)).toBe("Feld 3");
  });

  it("formats a roll", () => {
    const roll = {
      seq: 1,
      playerId: "a",
      dice: [3, 4] as [number, number],
      total: 7,
      from: 3,
      to: 10,
    };
    expect(rollText(roll, "Anna", board)).toBe("Anna würfelt 3 + 4 = 7: Feld 3 → Feld 10");
    expect(rollText(roll, "Anna")).toBe("Anna würfelt 3 + 4 = 7: Feld 3 → Feld 10");
  });

  it("formats a roll that wraps from 15 to 1", () => {
    const roll = {
      seq: 2,
      playerId: "a",
      dice: [1, 2] as [number, number],
      total: 3,
      from: 15,
      to: 2,
    };
    expect(rollText(roll, "Bo", board)).toBe("Bo würfelt 1 + 2 = 3: Feld 15 → Feld 2");
    const wrap = { ...roll, dice: [1, 1] as [number, number], total: 2, to: 1 };
    expect(rollText(wrap, "Bo", board)).toBe("Bo würfelt 1 + 1 = 2: Feld 15 → Feld 1");
  });

  it("formats the turn", () => {
    expect(turnText("Anna", true)).toBe("Du bist am Zug");
    expect(turnText("Anna", false)).toBe("Anna ist am Zug");
  });

  it("formats winners", () => {
    expect(winnersText([])).toBe("Die Partie ist beendet.");
    expect(winnersText(["Anna"])).toBe("Anna gewinnt die Partie.");
    expect(winnersText(["Anna", "Bo", "Cy"])).toBe("Anna, Bo und Cy gewinnen die Partie.");
  });

  it("formats a roll without a move", () => {
    const roll = {
      seq: 3,
      playerId: "a",
      dice: [3, 4] as [number, number],
      total: 7,
      from: 5,
      to: 5,
    };
    expect(rollText(roll, "Anna", board)).toBe("Anna würfelt 3 + 4 = 7: zieht nicht");
  });

  it("formats offer, spectator and jail texts", () => {
    expect(offerText("Anna", "Kranufer", false)).toBe("Anna entscheidet: Kranufer kaufen?");
    expect(offerText("Anna", "Kranufer", true)).toBe("Du entscheidest: Kranufer kaufen?");
    expect(spectatorText()).toBe("Du bist bankrott und schaust zu.");
    expect(jailNotice(0)).toBe("Du bist im Gefängnis.");
    expect(jailNotice(1)).toBe("Du bist im Gefängnis (1 Fehlversuch).");
    expect(jailNotice(2)).toBe("Du bist im Gefängnis (2 Fehlversuche).");
  });
});
