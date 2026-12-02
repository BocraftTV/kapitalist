import { describe, expect, it } from "vitest";
import { viewFor } from "./index.js";
import { makeState } from "./testkit.js";

function keys(v: unknown, out: string[] = []): string[] {
  if (Array.isArray(v)) v.forEach((x) => keys(x, out));
  else if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      out.push(k);
      keys(x, out);
    }
  return out;
}

describe("viewFor", () => {
  it("has no secret and no stateVersion key", () => {
    const all = keys(viewFor(makeState(), "p1"));
    expect(all).not.toContain("secret");
    expect(all).not.toContain("stateVersion");
    expect(all).not.toContain("decks");
  });
  it("counts decks", () => {
    const s = makeState();
    s.secret.decks.testkarten = ["a", "b", "c"];
    expect(viewFor(s, "p1").deckCounts).toEqual({ testkarten: 3 });
  });
  it("leaks no card ids and no secret", () => {
    const s = makeState();
    s.secret.decks.testkarten = ["card-a", "card-b", "card-c"];
    const json = JSON.stringify(viewFor(s, "p1"));
    for (const id of ["card-a", "card-b", "card-c", "secret"]) expect(json).not.toContain(id);
    expect(json).toContain("deckCounts");
  });
  it("computes allowed", () => {
    expect(viewFor(makeState(), "p1").allowed).toEqual({ rollDice: true, endTurn: false });
    expect(viewFor(makeState({ turnPhase: "end" }), "p1").allowed).toEqual({
      rollDice: false,
      endTurn: true,
    });
    expect(viewFor(makeState(), "p2").allowed).toEqual({ rollDice: false, endTurn: false });
    expect(viewFor(makeState({ removed: ["p1"] }), "p1").allowed.rollDice).toBe(false);
    expect(viewFor(makeState({ winners: ["p2"] }), "p1").allowed.rollDice).toBe(false);
  });
  it("shares no references with the state", () => {
    const s = makeState();
    s.lastRoll = { seq: 1, playerId: "p1", dice: [1, 2], total: 3, from: 0, to: 3 };
    const v = viewFor(s, "p1");
    expect(v.playerOrder).not.toBe(s.playerOrder);
    expect(v.positions).not.toBe(s.positions);
    expect(v.removedPlayerIds).not.toBe(s.removedPlayerIds);
    expect(v.winnerIds).not.toBe(s.winnerIds);
    expect(v.lastRoll).not.toBe(s.lastRoll);
    expect(v.lastRoll!.dice).not.toBe(s.lastRoll.dice);
    v.positions.p1 = 9;
    expect(s.positions.p1).toBe(0);
  });
});
