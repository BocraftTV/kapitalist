import { describe, expect, it } from "vitest";
import { testbrett } from "@kapitalist/engine/board-data";
import type { GameViewMessage, TradeViewMessage } from "@kapitalist/shared";
import {
  buildProposal,
  parseTradeMoney,
  toggleSquare,
  tradeOfferLines,
  tradeSideText,
  tradeableOf,
  TRADE_LABELS,
} from "./trade-text.js";

const id1 = testbrett.squares[1]!.id;
const id3 = testbrett.squares[3]!.id;
const name1 = testbrett.squares[1]!.name;
const name3 = testbrett.squares[3]!.name;
const empty = { money: 0, squares: [], jailCards: 0 };
const names: Record<string, string> = { a: "Anna", b: "Ben", c: "Cara" };
const name = (id: string) => names[id] ?? "?";

describe("tradeSideText", () => {
  it("lists squares, money and Freibriefe", () => {
    expect(tradeSideText({ money: 100, squares: [id1, id3], jailCards: 1 }, testbrett)).toBe(
      `${name1}, ${name3}, 100 K$ und 1 Freibrief`,
    );
    expect(tradeSideText({ money: 0, squares: [], jailCards: 2 }, testbrett)).toBe("2 Freibriefe");
    expect(tradeSideText({ money: 50, squares: [], jailCards: 0 }, testbrett)).toBe("50 K$");
  });
  it("reads nichts for an empty side", () => {
    expect(tradeSideText(empty, testbrett)).toBe("nichts");
  });
});

describe("tradeOfferLines", () => {
  const trade: TradeViewMessage = {
    id: 1,
    fromId: "a",
    toId: "b",
    offer: { money: 100, squares: [id1], jailCards: 0 },
    request: empty,
    interest: { from: 0, to: 5 },
  };
  it("writes the lines for the proposer", () => {
    const lines = tradeOfferLines(trade, testbrett, name, "a");
    expect(lines[0]).toBe("Dein Angebot an Ben");
    expect(lines[1]).toBe(`Du gibst: ${name1} und 100 K$`);
    expect(lines[2]).toBe("Du möchtest: nichts");
    expect(lines[3]).toBe("Ben zahlt 5 K$ Hypothekenzinsen.");
    expect(lines).toHaveLength(4);
  });
  it("writes the lines for the recipient and onlookers", () => {
    const toMe = tradeOfferLines(trade, testbrett, name, "b");
    expect(toMe[0]).toBe("Anna macht dir ein Angebot");
    expect(toMe[3]).toBe("Du zahlst 5 K$ Hypothekenzinsen.");
    const other = tradeOfferLines(trade, testbrett, name, "c");
    expect(other[0]).toBe("Anna bietet Ben einen Handel an");
  });
  it("omits the interest line when zero", () => {
    const lines = tradeOfferLines({ ...trade, interest: { from: 0, to: 0 } }, testbrett, name, "a");
    expect(lines).toHaveLength(3);
  });
});

describe("tradeableOf", () => {
  it("filters the tradeable squares by owner", () => {
    const game = {
      tradeable: [id1, id3],
      owners: { [id1]: "a", [id3]: "b" },
    } as unknown as GameViewMessage;
    expect(tradeableOf(game, "a")).toEqual([id1]);
    expect(tradeableOf(game, "c")).toEqual([]);
  });
});

describe("parseTradeMoney", () => {
  it("parses digits and rejects the rest", () => {
    expect(parseTradeMoney("")).toBe(0);
    expect(parseTradeMoney(" 150 ")).toBe(150);
    expect(parseTradeMoney("1000000")).toBe(1_000_000);
    expect(parseTradeMoney("1000001")).toBeNull();
    expect(parseTradeMoney("-5")).toBeNull();
    expect(parseTradeMoney("1,5")).toBeNull();
    expect(parseTradeMoney("abc")).toBeNull();
  });
});

describe("toggleSquare", () => {
  it("adds and removes without mutating", () => {
    const list = ["x"];
    expect(toggleSquare(list, "y")).toEqual(["x", "y"]);
    expect(toggleSquare(list, "x")).toEqual([]);
    expect(list).toEqual(["x"]);
  });
});

describe("buildProposal", () => {
  it("orders squares by board order and drops duplicates", () => {
    const msg = buildProposal(
      "b",
      { money: 10, squares: [id3, id1, id3], jailCards: 0 },
      empty,
      testbrett,
    );
    expect(msg).toEqual({
      type: "proposeTrade",
      partnerId: "b",
      offer: { money: 10, squares: [id1, id3], jailCards: 0 },
      request: empty,
    });
  });
});

describe("labels", () => {
  it("has the German button texts", () => {
    expect(TRADE_LABELS.open).toBe("Handeln");
    expect(TRADE_LABELS.accept).toBe("Annehmen");
    expect(TRADE_LABELS.decline).toBe("Ablehnen");
    expect(TRADE_LABELS.withdraw).toBe("Zurückziehen");
    expect(TRADE_LABELS.send).toBe("Angebot senden");
  });
});
