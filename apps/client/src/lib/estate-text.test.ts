import { describe, expect, it } from "vitest";
import {
  buildLabel,
  debtText,
  levelText,
  mortgageLabel,
  reasonText,
  redeemLabel,
  sellLabel,
  statusText,
} from "./estate-text.js";

const name = (id: string) => ({ a: "Anna", b: "Ben", c: "Cara" })[id] ?? "?";

describe("estate-text", () => {
  it("names building levels", () => {
    expect(levelText(0)).toBe("unbebaut");
    expect(levelText(1)).toBe("1 Haus");
    expect(levelText(4)).toBe("4 Häuser");
    expect(levelText(5)).toBe("Hotel");
  });
  it("formats button labels", () => {
    expect(buildLabel(50)).toBe("Bauen (50 K$)");
    expect(sellLabel(25)).toBe("Verkaufen (+25 K$)");
    expect(mortgageLabel(1500)).toBe("Hypothek (+1.500 K$)");
    expect(redeemLabel(33)).toBe("Einlösen (33 K$)");
  });
  it("builds the status line", () => {
    expect(statusText(2, true, true)).toBe("2 Häuser, Hypothek, Zinsen offen");
    expect(statusText(0, false, false)).toBe("unbebaut");
  });
  it("names the tax reason", () => {
    expect(reasonText("tax")).toBe("Steuer");
  });
  it("describes debts", () => {
    expect(
      debtText({ debtorId: "c", reason: "rent", creditors: [{ playerId: "a", amount: 20 }] }, name),
    ).toBe("Cara schuldet Anna 20 K$ (Miete)");
    expect(
      debtText(
        {
          debtorId: "c",
          reason: "card",
          creditors: [
            { playerId: "a", amount: 20 },
            { playerId: "b", amount: 20 },
            { playerId: null, amount: 5 },
          ],
        },
        name,
      ),
    ).toBe("Cara schuldet Anna 20 K$, Ben 20 K$ und der Bank 5 K$ (Karte)");
  });
});
