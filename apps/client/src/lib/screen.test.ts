import { describe, expect, it } from "vitest";
import { screenFor } from "./screen.js";

const game = {} as never;

describe("screenFor", () => {
  it("shows the lobby", () => {
    expect(screenFor({ status: "lobby", endReason: null, game: null })).toBe("lobby");
  });
  it("shows the game while playing", () => {
    expect(screenFor({ status: "playing", endReason: null, game })).toBe("game");
  });
  it("keeps the game screen when finished with a game", () => {
    expect(screenFor({ status: "finished", endReason: null, game })).toBe("game");
  });
  it("shows the ended notice on an end reason", () => {
    expect(screenFor({ status: "finished", endReason: "stateUnsupported", game: null })).toBe(
      "ended",
    );
  });
});
