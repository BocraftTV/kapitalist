import { describe, expect, it } from "vitest";
import { seatColor } from "./colors.js";

describe("seatColor", () => {
  const players = [0, 1, 2, 3, 4, 5].map((seat) => ({ id: `p${seat}`, seat }));

  it("maps seats 0 to 5 to their variable", () => {
    for (let seat = 0; seat < 6; seat++)
      expect(seatColor(`p${seat}`, players)).toBe(`var(--player-${seat})`);
  });

  it("falls back to seat 0 for unknown players", () => {
    expect(seatColor("x", players)).toBe("var(--player-0)");
  });
});
