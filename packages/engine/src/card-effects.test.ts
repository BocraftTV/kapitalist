import { describe, expect, it } from "vitest";
import { jailCardOptions, releaseJailCards, useJailCard } from "./cards.js";
import { applyAction, getBoard } from "./index.js";
import type { GameEvent, GameState } from "./index.js";
import { moveAndResolve } from "./movement.js";
import { createSeededRng } from "./rng.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";
import { viewFor } from "./view.js";

const board = getBoard("testbrett")!;
const DECK = "testkarten";

/** p1 stands on square 0 and walks onto the card square 2 with the given deck order. */
function draw(
  top: string[],
  spec: StateSpec = {},
  discards: string[] = [],
  rng: ReturnType<typeof createSeededRng> = createSeededRng(1),
) {
  const base = makeState(spec);
  const state: GameState = {
    ...base,
    secret: { decks: { [DECK]: top }, discards: { [DECK]: discards } },
  };
  const events: GameEvent[] = [];
  const next = moveAndResolve(state, board, "p1", 2 - (state.positions.p1 ?? 0), events, rng);
  return { state: next, events };
}
const types = (events: GameEvent[]) => events.map((e) => e.type);

describe("drawing", () => {
  it("moves a normal card to the discard pile and counts the draw pile", () => {
    const { state, events } = draw(["tk-gewinn", "tk-vor"]);
    expect(state.secret.decks[DECK]).toEqual(["tk-vor"]);
    expect(state.secret.discards[DECK]).toEqual(["tk-gewinn"]);
    expect(viewFor(state, "p1").deckCounts[DECK]).toBe(1);
    expect(events[0]).toMatchObject({ type: "cardDrawn", cardId: "tk-gewinn" });
  });
  it("reshuffles the discards with the injected Rng when the draw pile is empty", () => {
    const discards = ["tk-gewinn", "tk-vor", "tk-zurueck", "tk-bau"];
    const run = () => draw([], {}, discards, createSeededRng(7));
    const a = run();
    expect(types(a.events)[0]).toBe("deckShuffled");
    const left = [...a.state.secret.decks[DECK]!, ...a.state.secret.discards[DECK]!];
    expect([...left].sort()).toEqual([...discards].sort());
    expect(run().state).toEqual(a.state);
  });
});

describe("effects", () => {
  it("receive pays from the bank", () => {
    const { state, events } = draw(["tk-gewinn"]);
    expect(state.money.p1).toBe(1600);
    expect(state.turnPhase).toBe("end");
    expect(events[1]).toEqual({ type: "cardReceived", playerId: "p1", amount: 100 });
  });
  it("receive after a double keeps the roll phase", () => {
    expect(draw(["tk-gewinn"], { doublesInTurn: 1 }).state.turnPhase).toBe("roll");
  });
  it("pay charges the bank at once", () => {
    const { state, events } = draw(["tk-teuer"], { money: { p1: 3000 } });
    expect(state.money.p1).toBe(1000);
    expect(events[1]).toEqual({ type: "cardPaid", playerId: "p1", creditorId: null, amount: 2000 });
  });
  it("pay above cash but covered by liquidation starts a debt", () => {
    const { state } = draw(["tk-teuer"], {
      money: { p1: 1900 },
      owners: { "feld-1": "p1" },
      buildings: { "feld-1": 4 },
    });
    expect(state.turnPhase).toBe("debt");
    expect(state.debts[0]).toMatchObject({ debtorId: "p1", reason: "card" });
  });
  it("payPerBuilding counts houses and hotels separately", () => {
    const { state } = draw(["tk-bau"], {
      owners: { "feld-5": "p1", "feld-7": "p1", "feld-1": "p2" },
      buildings: { "feld-5": 3, "feld-7": 5, "feld-1": 4 },
    });
    expect(state.money.p1).toBe(1500 - 3 * 25 - 100);
  });
  it("payPerBuilding without buildings costs nothing", () => {
    const { state, events } = draw(["tk-bau"]);
    expect(state.money.p1).toBe(1500);
    expect(types(events)).toEqual(["cardDrawn"]);
  });
  it("goToJail sends to jail without a start bonus", () => {
    const { state, events } = draw(["tk-haft"]);
    expect(state.positions.p1).toBe(4);
    expect(state.jail).toEqual({ p1: 0 });
    expect(state.money.p1).toBe(1500);
    expect(events[1]).toEqual({ type: "sentToJail", playerId: "p1", reason: "card" });
  });
  it("moveTo moves forward and resolves the target (offer)", () => {
    const { state, events } = draw(["tk-ziehen"]);
    expect(state.positions.p1).toBe(5);
    expect(state.turnPhase).toBe("buy");
    expect(types(events)).toContain("propertyOffered");
  });
  it("moveTo past start pays the bonus", () => {
    const base = makeState({ positions: { p1: 8 } });
    const state: GameState = {
      ...base,
      secret: { decks: { [DECK]: ["tk-ziehen"] }, discards: { [DECK]: [] } },
    };
    const events: GameEvent[] = [];
    const s = moveAndResolve(state, board, "p1", 2, events, createSeededRng(1));
    expect(s.positions.p1).toBe(5);
    expect(s.money.p1).toBe(1500 + 200);
    expect(types(events).filter((t) => t === "passedStart")).toHaveLength(1);
  });
  it("moveBy forward and backward", () => {
    const fwd = draw(["tk-vor"]);
    expect(fwd.state.positions.p1).toBe(5);
    const back = draw(["tk-zurueck"]);
    expect(back.state.positions.p1).toBe(15);
    expect(back.state.money.p1).toBe(1500);
    expect(types(back.events)).not.toContain("passedStart");
  });
  it("payEachPlayer pays every other remaining player", () => {
    const { state } = draw(["tk-spende"], { bankrupt: ["p3"], players: ["p1", "p2", "p3", "p4"] });
    expect(state.money).toMatchObject({ p1: 1460, p2: 1520, p3: 1500, p4: 1520 });
  });
  it("payEachPlayer without money and assets ends in the split rule", () => {
    const { state } = draw(["tk-spende"], { money: { p1: 10 } });
    expect(state.bankruptPlayerIds).toEqual(["p1"]);
    // 10 split between p2 and p3 (5 each); nothing left for the bank
    expect(state.money).toMatchObject({ p1: 0, p2: 1505, p3: 1505 });
  });
  it("collectFromEachPlayer collects from everyone", () => {
    const { state } = draw(["tk-sammeln"]);
    expect(state.money).toMatchObject({ p1: 1550, p2: 1475, p3: 1475 });
  });
  it("collectFromEachPlayer with a poor payer starts a debt for the non-active player", () => {
    const { state } = draw(["tk-sammeln"], {
      money: { p2: 20 },
      owners: { "feld-9": "p2" },
    });
    expect(state.turnPhase).toBe("debt");
    expect(state.debts).toEqual([
      { debtorId: "p2", creditors: [{ playerId: "p1", amount: 25 }], reason: "card" },
    ]);
    expect(state.money).toMatchObject({ p1: 1525, p3: 1475 });
    const paid = applyAction(
      state,
      "p2",
      { type: "mortgage", squareId: "feld-9" },
      createDiceRng([]),
    );
    if (!paid.ok) throw new Error(paid.code);
    const done = applyAction(paid.state, "p2", { type: "payDebt" }, createDiceRng([]));
    if (!done.ok) throw new Error(done.code);
    expect(done.state.turnPhase).toBe("end");
    expect(done.state.activePlayerId).toBe("p1");
    expect(done.state.money.p1).toBe(1550);
  });
  it("orders the payers by seat after the active player", () => {
    const { state } = draw(["tk-sammeln"], {
      players: ["p2", "p1", "p3"],
      active: "p1",
      money: { p2: 0, p3: 0 },
    });
    expect(state.debts.length).toBe(0);
    expect(state.bankruptPlayerIds).toEqual(expect.arrayContaining(["p3"]));
  });
});

describe("Freibrief", () => {
  it("stays with the player and is missing from the deck", () => {
    const { state, events } = draw(["tk-freibrief", "tk-vor"]);
    expect(state.jailCards).toEqual({ p1: ["tk-freibrief"] });
    expect(state.secret.decks[DECK]).toEqual(["tk-vor"]);
    expect(state.secret.discards[DECK]).toEqual([]);
    expect(events[1]).toEqual({ type: "jailCardKept", playerId: "p1", cardId: "tk-freibrief" });
    expect(state.turnPhase).toBe("end");
  });
  it("is used before rolling and goes under the draw pile", () => {
    const s = makeState({ jail: { p1: 1 }, jailCards: { p1: ["tk-freibrief"] } });
    const state: GameState = {
      ...s,
      secret: { decks: { [DECK]: ["tk-vor"] }, discards: { [DECK]: [] } },
    };
    expect(jailCardOptions(state, "p1")).toBe(true);
    expect(jailCardOptions(state, "p2")).toBe(false);
    const r = useJailCard(state, "p1");
    if (!r.ok) throw new Error(r.code);
    expect(r.state.jail).toEqual({});
    expect(r.state.jailCards).toEqual({});
    expect(r.state.turnPhase).toBe("roll");
    expect(r.state.secret.decks[DECK]).toEqual(["tk-vor", "tk-freibrief"]);
    expect(r.events).toEqual([{ type: "jailCardUsed", playerId: "p1", cardId: "tk-freibrief" }]);
    expect(applyAction(state, "p1", { type: "useJailCard" }, createDiceRng([])).ok).toBe(true);
  });
  it("is rejected without a card or outside jail", () => {
    expect(useJailCard(makeState({ jail: { p1: 0 } }), "p1")).toEqual({
      ok: false,
      code: "NO_JAIL_CARD",
    });
    expect(useJailCard(makeState({ jailCards: { p1: ["tk-freibrief"] } }), "p1")).toEqual({
      ok: false,
      code: "NO_JAIL_CARD",
    });
    const held = { jail: { p1: 0 }, jailCards: { p1: ["tk-freibrief"] } };
    expect(useJailCard(makeState({ ...held, turnPhase: "end" }), "p1")).toEqual({
      ok: false,
      code: "WRONG_PHASE",
    });
    expect(useJailCard({ ...makeState(held), boardId: "nope" }, "p1")).toEqual({
      ok: false,
      code: "UNKNOWN_BOARD",
    });
  });
  it("is released to the heir or under the draw pile", () => {
    const s = makeState({ jailCards: { p1: ["tk-freibrief"] } });
    expect(releaseJailCards(s, "p1", "p2").jailCards).toEqual({ p2: ["tk-freibrief"] });
    const bank = releaseJailCards(
      { ...s, secret: { decks: { [DECK]: ["tk-vor"] }, discards: {} } },
      "p1",
      null,
    );
    expect(bank.jailCards).toEqual({});
    expect(bank.secret.decks[DECK]).toEqual(["tk-vor", "tk-freibrief"]);
    expect(releaseJailCards(s, "p2", null)).toBe(s);
  });
});
