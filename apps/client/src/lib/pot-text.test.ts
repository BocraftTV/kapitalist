import { describe, expect, it } from "vitest";
import { getBoard } from "@kapitalist/engine/board-data";
import { POT_OPTIONS, potDisplayText, potHint, potSettingText } from "./pot-text.js";

describe("pot-text", () => {
  it("offers off and on", () => {
    expect(POT_OPTIONS.map((o) => o.value)).toEqual([false, true]);
    expect(POT_OPTIONS.map((o) => o.label)).toEqual(["Aus", "An"]);
  });
  it("uses the blank-square names from the selected board", () => {
    expect(potHint(getBoard("lindenhafen"))).toContain("Ruhefeld (Stadtpark)");
    expect(potHint(getBoard("testbrett"))).toContain("Ruhefeld (Feld 6, Feld 8 und Feld 14)");
    expect(potHint(getBoard("testbrett"))).not.toContain("Stadtpark");
  });
  it("texts the setting", () => {
    expect(potSettingText(true)).toBe("Topf: An");
    expect(potSettingText(false)).toBe("Topf: Aus");
  });
  it("texts the pot", () => {
    expect(potDisplayText(null)).toBeNull();
    expect(potDisplayText(0)).toBe("Topf: 0 K$");
    expect(potDisplayText(1250)).toBe("Topf: 1.250 K$");
  });
});
