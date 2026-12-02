import { describe, expect, it } from "vitest";
import { formatMoney } from "./money.js";

describe("formatMoney", () => {
  it("groups thousands with dots", () => {
    expect(formatMoney(1500)).toBe("1.500 K$");
    expect(formatMoney(0)).toBe("0 K$");
    expect(formatMoney(999)).toBe("999 K$");
    expect(formatMoney(1000)).toBe("1.000 K$");
    expect(formatMoney(1234567)).toBe("1.234.567 K$");
    expect(formatMoney(-50)).toBe("-50 K$");
    expect(formatMoney(-1500)).toBe("-1.500 K$");
  });
});
