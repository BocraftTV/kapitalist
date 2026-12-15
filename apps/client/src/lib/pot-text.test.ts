import { describe, expect, it } from "vitest";
import { POT_OPTIONS, potDisplayText, potHint, potSettingText } from "./pot-text.js";

describe("pot-text", () => {
  it("offers off and on", () => {
    expect(POT_OPTIONS.map((o) => o.value)).toEqual([false, true]);
    expect(POT_OPTIONS.map((o) => o.label)).toEqual(["Aus", "An"]);
    expect(potHint).toContain("Topf");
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
