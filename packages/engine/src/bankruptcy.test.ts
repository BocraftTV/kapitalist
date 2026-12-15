import { describe, expect, it } from "vitest";
import { getBoard } from "./index.js";
import type { GameEvent } from "./index.js";
import { transferBankruptcy } from "./economy.js";
import { propertyTerms } from "./terms.js";
import { makeState } from "./testkit.js";

const board = getBoard("testbrett")!;
const terms = (id: string) => propertyTerms(board, makeState(), id)!;
const interest = (id: string) => terms(id).redeem - terms(id).mortgage;

describe("bankruptcy settlement", () => {
  it("to one player: sells buildings, passes cash plus sale, keeps mortgages", () => {
    const sell = terms("feld-1").sell;
    const s = makeState({
      money: { p1: 40 },
      owners: { "feld-1": "p1", "feld-3": "p1", "feld-5": "p3" },
      buildings: { "feld-1": 2 },
      mortgaged: ["feld-3"],
    });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(s, board, "p1", ["p2"], false, events);
    const interest3 = interest("feld-3");
    expect(r.buildings).toEqual({});
    expect(r.mortgaged).toEqual(["feld-3"]);
    expect(r.owners).toEqual({ "feld-1": "p2", "feld-3": "p2", "feld-5": "p3" });
    expect(r.money).toEqual({ p1: 0, p2: 1500 + 40 + 2 * sell - interest3, p3: 1500 });
    expect(r.interestDue).toEqual([]);
    expect(events).toContainEqual({
      type: "bankrupt",
      playerId: "p1",
      creditorIds: ["p2"],
      heirId: "p2",
      money: 40 + 2 * sell,
      buildingSale: 2 * sell,
      toBank: 0,
    });
    expect(events).toContainEqual({
      type: "mortgageInterestPaid",
      playerId: "p2",
      square: 3,
      amount: interest3,
    });
  });
  it("pays interest in board order as far as the cash allows, marks the rest", () => {
    const i1 = interest("feld-1");
    const s = makeState({
      money: { p1: 0, p2: i1 },
      owners: { "feld-3": "p1", "feld-1": "p1", "feld-5": "p1" },
      mortgaged: ["feld-5", "feld-3", "feld-1"],
    });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(s, board, "p1", ["p2"], false, events);
    expect(r.money.p2).toBe(0);
    expect(r.interestDue).toEqual(["feld-3", "feld-5"]);
    expect(events.filter((e) => e.type === "mortgageInterestPaid")).toHaveLength(1);
    expect(events.filter((e) => e.type === "mortgageInterestDeferred")).toHaveLength(2);
    expect(Object.values(r.money).every((m) => m >= 0)).toBe(true);
  });
  it("clears the debtor's old marks on takeover", () => {
    const s = makeState({
      money: { p1: 0 },
      owners: { "feld-1": "p1" },
      mortgaged: ["feld-1"],
      interestDue: ["feld-1"],
    });
    const r = transferBankruptcy(s, board, "p1", ["p2"], false, []);
    expect(r.interestDue).toEqual([]);
  });
  it("to the bank: everything is cleared and squares become free", () => {
    const s = makeState({
      money: { p1: 70 },
      owners: { "feld-1": "p1", "feld-3": "p1", "feld-5": "p2" },
      buildings: { "feld-1": 1, "feld-5": 1 },
      mortgaged: ["feld-3", "feld-5"],
      interestDue: ["feld-3"],
    });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(s, board, "p1", [], false, events);
    expect(r.owners).toEqual({ "feld-5": "p2" });
    expect(r.buildings).toEqual({ "feld-5": 1 });
    expect(r.mortgaged).toEqual(["feld-5"]);
    expect(r.interestDue).toEqual([]);
    expect(events).toContainEqual({
      type: "bankrupt",
      playerId: "p1",
      creditorIds: [],
      heirId: null,
      money: 0,
      buildingSale: 0,
      toBank: 70,
    });
  });
  it("3 creditors and 100 K$: 33 each, 1 to the bank, buildings without payment", () => {
    const s = makeState({
      players: ["p1", "p2", "p3", "p4"],
      money: { p1: 100 },
      owners: { "feld-1": "p1" },
      buildings: { "feld-1": 3 },
    });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(s, board, "p1", ["p2", "p3", "p4"], false, events);
    expect(r.money).toEqual({ p1: 0, p2: 1533, p3: 1533, p4: 1533 });
    expect(r.owners).toEqual({});
    expect(r.buildings).toEqual({});
    expect(events).toContainEqual({
      type: "bankrupt",
      playerId: "p1",
      creditorIds: ["p2", "p3", "p4"],
      heirId: null,
      money: 99,
      buildingSale: 0,
      toBank: 1,
    });
  });
  it("auctions properties when one player shares the bank as a creditor", () => {
    const state = makeState({ owners: { "feld-1": "p1" } });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(state, board, "p1", ["p2"], true, events);
    expect(r.owners).toEqual({});
    expect(r.auctionQueue).toContain(board.squares.findIndex((square) => square.id === "feld-1"));
    expect(events[0]).toMatchObject({ type: "bankrupt", heirId: null });
  });
  it("ends the game when fewer than 2 players are alive", () => {
    const s = makeState({ players: ["p1", "p2"], money: { p1: 5 } });
    const events: GameEvent[] = [];
    const r = transferBankruptcy(s, board, "p1", ["p2"], false, events);
    expect(r.winnerIds).toEqual(["p2"]);
    expect(events.at(-1)).toEqual({ type: "gameEnded", winnerIds: ["p2"] });
  });
});
