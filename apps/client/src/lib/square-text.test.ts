import { describe, expect, it } from "vitest";
import { ferryRentText, taxText, utilityFactorText, utilityRentText } from "./square-text.js";

describe("square texts", () => {
  it("formats ferry rents", () => {
    expect(ferryRentText([25, 50, 100, 200])).toBe(
      "Miete 25 K$ / 50 K$ / 100 K$ / 200 K$ (bei 1 bis 4 Anlegern)",
    );
  });
  it("formats utility rents", () => {
    expect(utilityRentText([4, 10])).toBe("Miete: Augensumme × 4, mit 2 Werken × 10");
  });
  it("formats utility factors", () => {
    expect(utilityFactorText(0)).toBe("keine Miete");
    expect(utilityFactorText(4)).toBe("Miete: Augensumme × 4");
  });
  it("formats tax", () => {
    expect(taxText(200)).toBe("Steuer 200 K$");
  });
});
