import { describe, expect, it } from "vitest";
import { applyAction, applyHostAction, viewFor } from "./index.js";
import { getBoard } from "./boards/registry.js";
import { moveAndResolve } from "./movement.js";
import { createDiceRng } from "./test-rng.js";
import { makeState } from "./testkit.js";
import type { StateSpec } from "./testkit.js";
import type { Action, GameEvent, GameState } from "./index.js";
import { JAIL_FEE } from "./rules/constants.js";

const hafen = (spec: StateSpec = {}) =>
  makeState({ boardId: "testhafen", rules: { pot: true }, ...spec });
const run = (s: GameState, p: string, a: Action, faces: number[] = []) => {
  const r = applyAction(s, p, a, createDiceRng(faces));
  if (!r.ok) throw new Error(`rejected: ${r.code}`);
  return r;
};
const roll = (s: GameState, faces: number[]) => run(s, "p1", { type: "rollDice" }, faces);
const types = (events: GameEvent[]) => events.map((e) => e.type);

describe("tax", () => {
  it("goes into the pot with the variant", () => {
    const r = roll(hafen(), [1, 2]);
    expect(r.state.money["p1"]).toBe(1400);
    expect(r.state.pot).toBe(100);
    expect(r.events).toContainEqual({
      type: "taxPaid",
      playerId: "p1",
      square: 3,
      amount: 100,
      toPot: true,
    });
  });
  it("goes to the bank without the variant", () => {
    const r = roll(hafen({ rules: { pot: false } }), [1, 2]);
    expect(r.state.pot).toBe(0);
    expect(r.events).toContainEqual(expect.objectContaining({ type: "taxPaid", toPot: false }));
  });
});

describe("payout on a blank square", () => {
  it("pays the whole pot", () => {
    const r = roll(hafen({ pot: 250 }), [4, 5]);
    expect(r.state.money["p1"]).toBe(1750);
    expect(r.state.pot).toBe(0);
    expect(r.events).toContainEqual({ type: "potWon", playerId: "p1", square: 9, amount: 250 });
  });
  it("emits nothing for an empty pot", () => {
    const r = roll(hafen(), [4, 5]);
    expect(types(r.events)).not.toContain("potWon");
    expect(r.state.money["p1"]).toBe(1500);
  });
  it("does nothing when passing", () => {
    const r = roll(hafen({ pot: 250, positions: { p1: 7 } }), [1, 2]);
    expect(r.state.pot).toBe(250);
    expect(types(r.events)).not.toContain("potWon");
  });
  it("does nothing without the variant", () => {
    const r = roll(hafen({ pot: 250, rules: { pot: false } }), [4, 5]);
    expect(r.state.pot).toBe(250);
    expect(types(r.events)).not.toContain("potWon");
  });
  it("pays on a card move", () => {
    const state = hafen({ pot: 250, positions: { p1: 7 } });
    const events: GameEvent[] = [];
    const s = moveAndResolve(
      state,
      getBoard("testhafen")!,
      "p1",
      2,
      events,
      createDiceRng([]),
      true,
    );
    expect(events).toContainEqual({ type: "potWon", playerId: "p1", square: 9, amount: 250 });
    expect(s.pot).toBe(0);
    expect(s.money["p1"]).toBe(1750);
  });
});

describe("jail fee", () => {
  it("voluntary fee goes into the pot", () => {
    const r = run(hafen({ jail: { p1: 1 }, positions: { p1: 4 } }), "p1", { type: "payJailFee" });
    expect(r.state.pot).toBe(JAIL_FEE);
    expect(r.events).toEqual([
      { type: "jailFeePaid", playerId: "p1", amount: JAIL_FEE, forced: false, toPot: true },
    ]);
  });
  it("forced fee goes into the pot, then the move pays it out", () => {
    const r = roll(hafen({ jail: { p1: 2 }, positions: { p1: 4 }, pot: 30 }), [2, 3]);
    expect(r.events).toContainEqual({
      type: "jailFeePaid",
      playerId: "p1",
      amount: JAIL_FEE,
      forced: true,
      toPot: true,
    });
    expect(r.state.positions["p1"]).toBe(9);
    expect(r.events).toContainEqual({ type: "potWon", playerId: "p1", square: 9, amount: 80 });
    expect(r.state.pot).toBe(0);
    expect(r.state.money["p1"]).toBe(1500 - JAIL_FEE + 80);
  });
});

describe("debts", () => {
  const debt = (reason: "tax" | "jailFee" | "rent", creditor: string | null) => ({
    debtorId: "p1",
    creditors: [{ playerId: creditor, amount: 100 }],
    reason,
  });
  const inDebt = (reason: "tax" | "jailFee" | "rent", creditor: string | null) =>
    hafen({
      turnPhase: "debt",
      money: { p1: 150 },
      debts: [debt(reason, creditor)],
      resume: { type: "phase", phase: "end" },
    });
  it.each(["tax", "jailFee"] as const)("a paid %s debt goes into the pot", (reason) => {
    const r = run(inDebt(reason, null), "p1", { type: "payDebt" });
    expect(r.state.pot).toBe(100);
    expect(r.events[0]).toMatchObject({ type: "debtPaid", toPot: true });
  });
  it("a rent debt does not", () => {
    const r = run(inDebt("rent", "p2"), "p1", { type: "payDebt" });
    expect(r.state.pot).toBe(0);
    expect(r.events[0]).toMatchObject({ type: "debtPaid", toPot: false });
  });
  it("bankruptcy on a tax debt leaves the pot alone", () => {
    const s = hafen({
      turnPhase: "debt",
      money: { p1: 10 },
      pot: 40,
      debts: [debt("tax", null)],
      resume: { type: "phase", phase: "end" },
    });
    const r = run(s, "p1", { type: "declareBankruptcy" });
    expect(r.state.pot).toBe(40);
    expect(r.state.bankruptPlayerIds).toContain("p1");
  });
});

describe("other money flows", () => {
  it("removePlayer leaves the pot alone", () => {
    const r = applyHostAction(
      hafen({ pot: 40 }),
      { type: "removePlayer", playerId: "p2" },
      createDiceRng([]),
    );
    if (!r.ok) throw new Error(`rejected: ${r.code}`);
    expect(r.state.pot).toBe(40);
  });
  it("a card payment does not feed the pot", () => {
    const base = makeState({ rules: { pot: true }, money: { p1: 3000 } });
    const board = getBoard("testbrett")!;
    const decks = base.secret.decks;
    const state = {
      ...base,
      secret: { ...base.secret, decks: { testkarten: ["tk-teuer", ...decks["testkarten"]!] } },
    };
    const events: GameEvent[] = [];
    const s = moveAndResolve(state, board, "p1", 2, events, createDiceRng([]));
    expect(types(events)).toContain("cardPaid");
    expect(s.pot).toBe(0);
  });
});

describe("pot stays untouched (R45-R48)", () => {
  const taxDebt = (money = 10) =>
    hafen({
      turnPhase: "debt",
      money: { p1: money },
      pot: 40,
      debts: [{ debtorId: "p1", creditors: [{ playerId: null, amount: 100 }], reason: "tax" }],
      resume: { type: "phase", phase: "end" },
    });
  it("no card on testbrett lands on a blank square, so no card draw pays the pot", () => {
    const board = getBoard("testbrett")!;
    const kinds = (i: number) => board.squares[i]!.kind;
    expect([kinds(5), kinds(15), kinds(13), kinds(7)]).not.toContain("blank");
  });
  it.each(["tax", "jailFee"] as const)("removePlayer of a %s debtor leaves the pot", (reason) => {
    const s = hafen({
      turnPhase: "debt",
      money: { p1: 10 },
      pot: 40,
      debts: [{ debtorId: "p1", creditors: [{ playerId: null, amount: 100 }], reason }],
      resume: { type: "phase", phase: "end" },
    });
    const r = applyHostAction(s, { type: "removePlayer", playerId: "p1" }, createDiceRng([]));
    if (!r.ok) throw new Error(`rejected: ${r.code}`);
    expect(r.state.pot).toBe(40);
  });
  it("immediate bankruptcy on an uncoverable tax leaves the pot", () => {
    const r = roll(hafen({ money: { p1: 50 }, pot: 40 }), [1, 2]);
    expect(r.state.bankruptPlayerIds).toContain("p1");
    expect(r.state.pot).toBe(40);
  });
  it("bankruptcy on the forced jail fee leaves the pot", () => {
    const r = roll(
      hafen({ jail: { p1: 2 }, positions: { p1: 4 }, money: { p1: 10 }, pot: 40 }),
      [2, 3],
    );
    expect(r.state.bankruptPlayerIds).toContain("p1");
    expect(r.state.pot).toBe(40);
  });
  it("host skipTurn during a tax debt leaves the pot", () => {
    const s = taxDebt();
    const r = applyHostAction(s, { type: "skipTurn", turn: s.turn }, createDiceRng([]));
    if (!r.ok) throw new Error(`rejected: ${r.code}`);
    expect(r.state.pot).toBe(40);
  });
});

describe("variant off", () => {
  const off = (spec: StateSpec = {}) => hafen({ rules: { pot: false }, ...spec });
  it("voluntary jail fee", () => {
    const r = run(off({ jail: { p1: 1 }, positions: { p1: 4 } }), "p1", { type: "payJailFee" });
    expect(r.state.pot).toBe(0);
    expect(r.events).toEqual([
      { type: "jailFeePaid", playerId: "p1", amount: JAIL_FEE, forced: false, toPot: false },
    ]);
  });
  it("forced jail fee", () => {
    const r = roll(off({ jail: { p1: 2 }, positions: { p1: 4 } }), [2, 3]);
    expect(r.state.pot).toBe(0);
    expect(r.events).toContainEqual({
      type: "jailFeePaid",
      playerId: "p1",
      amount: JAIL_FEE,
      forced: true,
      toPot: false,
    });
  });
  it("paid tax debt", () => {
    const s = off({
      turnPhase: "debt",
      money: { p1: 150 },
      debts: [{ debtorId: "p1", creditors: [{ playerId: null, amount: 100 }], reason: "tax" }],
      resume: { type: "phase", phase: "end" },
    });
    const r = run(s, "p1", { type: "payDebt" });
    expect(r.state.pot).toBe(0);
    expect(r.events[0]).toMatchObject({ type: "debtPaid", toPot: false });
  });
});

describe("view", () => {
  it("shows the pot only with the variant", () => {
    const on = hafen({ pot: 120 });
    const off = hafen({ pot: 120, rules: { pot: false } });
    for (const id of ["p1", "p2", "p3"]) {
      expect(viewFor(on, id).pot).toBe(120);
      expect(viewFor(off, id).pot).toBeNull();
    }
  });
});
