import { describe, expect, it } from "vitest";
import type { Action, ActionErrorCode, GameEvent, GameView, HostAction } from "@kapitalist/engine";
import {
  clientMessageSchema,
  gameViewSchema,
  roomViewSchema,
  serverMessageSchema,
  wsErrorCodeSchema,
} from "./index.js";
import type {
  ActionMessage,
  GameEventMessage,
  GameViewMessage,
  HostActionMessage,
  WsErrorCode,
} from "./index.js";

// Compile-time checks: the wire schema and the engine types must not drift apart.
type Equal<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const eventsMatchEngine: Equal<GameEventMessage, GameEvent> = true;
const viewMatchesEngine: Equal<GameViewMessage, GameView> = true;
const engineErrorsCovered: ActionErrorCode extends WsErrorCode ? true : false = true;
const actionsMatchEngine: ActionMessage extends Action ? true : false = true;
// transferHost is a server-only room action: every other host message is an engine host action
const hostActionsMatchEngine: Exclude<
  HostActionMessage,
  { type: "transferHost" }
> extends HostAction
  ? true
  : false = true;

const game = {
  boardId: "testbrett",
  playerOrder: ["p1", "p2"],
  activePlayerId: "p1",
  turnPhase: "end",
  turn: 1,
  positions: { p1: 7, p2: 0 },
  lastRoll: { seq: 1, playerId: "p1", dice: [3, 4], total: 7, from: 0, to: 7 },
  winnerIds: [],
  removedPlayerIds: [],
  bankruptPlayerIds: [],
  money: { p1: 1500, p2: 1500 },
  owners: { kranufer: "p2" },
  jail: { p2: 1 },
  doublesInTurn: 0,
  offerSquare: null,
  jailFee: 50,
  deckCounts: { testkarten: 0 },
  buildings: {},
  mortgaged: [],
  interestDue: [],
  pot: null,
  supply: { houses: 32, hotels: 12 },
  debts: [],
  rents: { kranufer: 16 },
  ferryRents: [25, 50, 100, 200],
  utilityMultipliers: [4, 10],
  utilityFactors: { "kraftwerk-am-kai": 4 },
  terms: { kranufer: { mortgage: 80, redeem: 88, sell: 25 } },
  auction: null,
  auctionQueue: [],
  trade: null,
  tradeable: [],
  jailCards: {},
  log: [{ seq: 1, event: { type: "gameStarted", firstPlayerId: "p1" } }],
  allowed: {
    rollDice: false,
    endTurn: true,
    buyProperty: false,
    declineProperty: false,
    payJailFee: false,
    build: [],
    sellBuilding: [],
    mortgage: [],
    redeem: [],
    payDebt: false,
    declareBankruptcy: false,
    bid: false,
    passAuction: false,
    useJailCard: false,
    proposeTrade: [],
    acceptTrade: false,
    declineTrade: false,
    withdrawTrade: false,
  },
};

const room = {
  roomId: "K7M2XQ",
  status: "playing",
  version: 3,
  you: { playerId: "p1", isHost: true },
  players: [
    { id: "p1", name: "Anna", seat: 0, isHost: true, connected: true, removed: false },
    { id: "p2", name: "Ben", seat: 1, isHost: false, connected: false, removed: false },
  ],
  settings: { pot: false },
  gameNo: 1,
  publicUrl: null,
  endReason: null,
  game,
};

describe("protocol", () => {
  it("keeps the compile-time checks", () => {
    expect([
      eventsMatchEngine,
      viewMatchesEngine,
      engineErrorsCovered,
      actionsMatchEngine,
      hostActionsMatchEngine,
    ]).toEqual([true, true, true, true, true]);
  });

  it("parses game and room views", () => {
    expect(gameViewSchema.parse(game)).toEqual(game);
    expect(roomViewSchema.parse(room)).toEqual(room);
    expect(
      roomViewSchema.parse({ ...room, endReason: "stateUnsupported", game: null }).game,
    ).toBeNull();
    expect(roomViewSchema.safeParse({ ...room, endReason: "other" }).success).toBe(false);
    expect(
      gameViewSchema.safeParse({ ...game, lastRoll: { ...game.lastRoll, dice: [1] } }).success,
    ).toBe(false);
  });

  it("parses phase buy and an open offer", () => {
    const buy = { ...game, turnPhase: "buy", offerSquare: 7 };
    expect(gameViewSchema.parse(buy)).toEqual(buy);
  });

  it("parses a debt view with two creditors, one of them the bank", () => {
    const debt = {
      ...game,
      turnPhase: "debt",
      buildings: { kranufer: 5 },
      debts: [
        {
          debtorId: "p2",
          reason: "card",
          creditors: [
            { playerId: "p1", amount: 20 },
            { playerId: null, amount: 40 },
          ],
        },
      ],
      allowed: { ...game.allowed, payDebt: true, declareBankruptcy: true },
    };
    expect(gameViewSchema.parse(debt)).toEqual(debt);
  });

  it("parses an auction view", () => {
    const auction = {
      ...game,
      turnPhase: "auction",
      auction: {
        square: 7,
        highBid: 0,
        highBidderId: null,
        bidderId: "p2",
        passedIds: ["p1"],
        minBid: 10,
      },
      auctionQueue: [9],
      jailCards: { p1: 1 },
      allowed: { ...game.allowed, bid: true, passAuction: true },
    };
    expect(gameViewSchema.parse(auction)).toEqual(auction);
  });

  it("parses a trade-phase view and the trade events", () => {
    const side = { money: 50, squares: ["kranufer"], jailCards: 0 };
    const empty = { money: 0, squares: [], jailCards: 1 };
    const trade = {
      ...game,
      turnPhase: "trade",
      trade: {
        id: 1,
        fromId: "p1",
        toId: "p2",
        offer: side,
        request: empty,
        interest: { from: 0, to: 9 },
      },
      tradeable: ["kranufer"],
      allowed: { ...game.allowed, endTurn: false, acceptTrade: true, declineTrade: true },
    };
    expect(gameViewSchema.parse(trade)).toEqual(trade);
    const events = [
      {
        type: "tradeProposed",
        tradeId: 1,
        playerId: "p1",
        partnerId: "p2",
        offer: side,
        request: empty,
      },
      {
        type: "tradeAccepted",
        tradeId: 1,
        playerId: "p2",
        partnerId: "p1",
        offer: side,
        request: empty,
      },
      { type: "tradeDeclined", tradeId: 1, playerId: "p2", partnerId: "p1" },
      { type: "tradeWithdrawn", tradeId: 1, playerId: "p1", partnerId: "p2" },
      { type: "tradeLapsed", tradeId: 1, playerId: "p1", partnerId: "p2", reason: "skipped" },
    ];
    for (const event of events) {
      const v = { ...game, log: [{ seq: 1, event }] };
      expect(gameViewSchema.safeParse(v).success, JSON.stringify(event)).toBe(true);
    }
    const bad = { ...events[4], reason: "other" };
    expect(gameViewSchema.safeParse({ ...game, log: [{ seq: 1, event: bad }] }).success).toBe(
      false,
    );
  });

  it("parses card and auction events, including moveBy -3 and payEachPlayer", () => {
    const events = [
      {
        type: "cardDrawn",
        playerId: "p1",
        deckId: "testkarten",
        cardId: "c1",
        effect: { type: "moveBy", steps: -3 },
      },
      {
        type: "cardDrawn",
        playerId: "p1",
        deckId: "testkarten",
        cardId: "c2",
        effect: { type: "payEachPlayer", amount: 20 },
      },
      { type: "deckShuffled", deckId: "testkarten" },
      { type: "cardPaid", playerId: "p1", creditorId: null, amount: 20 },
      { type: "sentToJail", playerId: "p1", reason: "card" },
      { type: "auctionStarted", square: 7, reason: "declined" },
      { type: "auctionEnded", square: 7, reason: "noBids" },
      {
        type: "cardDrawn",
        playerId: "p1",
        deckId: "testkarten",
        cardId: "c3",
        effect: { type: "moveToNearest", kind: "ferry" },
      },
      { type: "taxPaid", playerId: "p1", square: 3, amount: 100, toPot: false },
      { type: "taxPaid", playerId: "p1", square: 3, amount: 100, toPot: true },
      { type: "jailFeePaid", playerId: "p1", amount: 50, forced: true, toPot: true },
      {
        type: "debtPaid",
        playerId: "p1",
        creditors: [{ playerId: null, amount: 100 }],
        toPot: true,
      },
      { type: "potWon", playerId: "p1", square: 9, amount: 250 },
      {
        type: "ferryRent",
        playerId: "p1",
        ownerId: "p2",
        square: 2,
        owned: 2,
        baseRent: 50,
        multiplier: 2,
        amount: 100,
      },
      {
        type: "utilityRent",
        playerId: "p1",
        ownerId: "p2",
        square: 6,
        total: 7,
        multiplier: 10,
        amount: 70,
      },
      { type: "utilityDiceRolled", playerId: "p1", dice: [3, 4], total: 7 },
    ];
    for (const event of events) {
      const v = { ...game, log: [{ seq: 1, event }] };
      expect(gameViewSchema.safeParse(v).success, JSON.stringify(event)).toBe(true);
    }
  });

  it("rejects an unknown nearest kind and parses a tax debt", () => {
    const bad = {
      type: "cardDrawn",
      playerId: "p1",
      deckId: "d",
      cardId: "c",
      effect: { type: "moveToNearest", kind: "start" },
    };
    expect(gameViewSchema.safeParse({ ...game, log: [{ seq: 1, event: bad }] }).success).toBe(
      false,
    );
    const tax = {
      ...game,
      debts: [{ debtorId: "p2", reason: "tax", creditors: [{ playerId: null, amount: 100 }] }],
    };
    expect(gameViewSchema.safeParse(tax).success).toBe(true);
  });

  it("rejects building level 6 and negative amounts", () => {
    expect(gameViewSchema.safeParse({ ...game, buildings: { kranufer: 6 } }).success).toBe(false);
    const debt = (amount: number) => ({
      ...game,
      debts: [{ debtorId: "p2", reason: "rent", creditors: [{ playerId: null, amount }] }],
    });
    expect(gameViewSchema.safeParse(debt(10)).success).toBe(true);
    expect(gameViewSchema.safeParse(debt(-10)).success).toBe(false);
    expect(
      gameViewSchema.safeParse({
        ...game,
        log: [
          {
            seq: 1,
            event: { type: "buildingBought", playerId: "p1", square: 1, level: 6, cost: 5 },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it("validates buildingSold from and level", () => {
    const sold = (from: number, level: number) =>
      gameViewSchema.safeParse({
        ...game,
        log: [
          {
            seq: 1,
            event: { type: "buildingSold", playerId: "p1", square: 1, from, level, refund: 5 },
          },
        ],
      }).success;
    expect(sold(1, 0)).toBe(true);
    expect(sold(5, 0)).toBe(true);
    expect(sold(5, 4)).toBe(true);
    expect(sold(5, 5)).toBe(false);
    expect(sold(0, 0)).toBe(false);
  });

  it("rejects negative money and a jail value of 3", () => {
    expect(gameViewSchema.safeParse({ ...game, money: { p1: -1, p2: 0 } }).success).toBe(false);
    expect(gameViewSchema.safeParse({ ...game, jail: { p2: 3 } }).success).toBe(false);
  });

  it("accepts valid client messages", () => {
    const tside = { money: 100, squares: ["kranufer"], jailCards: 1 };
    const ok = [
      { type: "hello", roomId: "K7M2XQ", token: "t" },
      { type: "start" },
      { type: "action", reqId: "c1", action: { type: "rollDice" } },
      { type: "action", action: { type: "endTurn" } },
      { type: "action", action: { type: "buyProperty" } },
      { type: "action", reqId: "c3", action: { type: "declineProperty" } },
      { type: "action", action: { type: "payJailFee" } },
      { type: "action", action: { type: "build", squareId: "kranufer" } },
      { type: "action", action: { type: "sellBuilding", squareId: "kranufer" } },
      { type: "action", action: { type: "mortgage", squareId: "kranufer" } },
      { type: "action", action: { type: "redeem", squareId: "kranufer" } },
      { type: "action", action: { type: "payDebt" } },
      { type: "action", action: { type: "declareBankruptcy" } },
      { type: "action", action: { type: "bid", amount: 40 } },
      { type: "action", action: { type: "passAuction" } },
      { type: "action", action: { type: "useJailCard" } },
      {
        type: "action",
        action: { type: "proposeTrade", partnerId: "p2", offer: tside, request: tside },
      },
      { type: "action", action: { type: "acceptTrade", tradeId: 1 } },
      { type: "action", action: { type: "declineTrade", tradeId: 1 } },
      { type: "action", action: { type: "withdrawTrade" } },
      { type: "host", reqId: "h1", action: { type: "skipTurn", turn: 2 } },
      { type: "host", action: { type: "removePlayer", playerId: "p2" } },
      { type: "host", action: { type: "transferHost", playerId: "p2" } },
      { type: "backToLobby" },
    ];
    for (const m of ok)
      expect(clientMessageSchema.safeParse(m).success, JSON.stringify(m)).toBe(true);
  });

  it("rejects invalid client messages", () => {
    const tside = { money: 100, squares: ["kranufer"], jailCards: 0 };
    const propose = (extra: object) => ({
      type: "action",
      action: { type: "proposeTrade", partnerId: "p2", offer: tside, request: tside, ...extra },
    });
    const bad = [
      { type: "hello", roomId: "K7M2XQ" },
      { type: "action", action: { type: "attack" } },
      { type: "action", action: { type: "rollDice", extra: 1 } },
      { type: "action", action: { type: "buyProperty", extra: 1 } },
      { type: "action", action: { type: "declineProperty", extra: 1 } },
      { type: "action", action: { type: "payJailFee", extra: 1 } },
      { type: "action", action: { type: "build" } },
      { type: "action", action: { type: "build", squareId: "" } },
      { type: "action", action: { type: "build", squareId: "x".repeat(65) } },
      { type: "action", action: { type: "mortgage", squareId: 3 } },
      { type: "action", action: { type: "payDebt", squareId: "kranufer" } },
      { type: "action", action: { type: "declareBankruptcy", extra: 1 } },
      { type: "action", action: { type: "bid" } },
      { type: "action", action: { type: "bid", amount: 0 } },
      { type: "action", action: { type: "bid", amount: 1.5 } },
      { type: "action", action: { type: "bid", amount: 1_000_001 } },
      { type: "action", action: { type: "passAuction", extra: 1 } },
      { type: "action", action: { type: "useJailCard", extra: 1 } },
      propose({ extra: 1 }),
      propose({ partnerId: undefined }),
      propose({ offer: { ...tside, money: -1 } }),
      propose({ offer: { ...tside, money: 1.5 } }),
      propose({ request: { ...tside, money: 1_000_001 } }),
      propose({ request: { ...tside, jailCards: -1 } }),
      propose({ offer: { ...tside, extra: 1 } }),
      { type: "action", action: { type: "acceptTrade", tradeId: 0 } },
      { type: "action", action: { type: "declineTrade", tradeId: 1.5 } },
      { type: "action", action: { type: "acceptTrade" } },
      { type: "action", action: { type: "withdrawTrade", extra: 1 } },
      { type: "host", action: { type: "skipTurn", turn: 0 } },
      { type: "host", action: { type: "removePlayer" } },
      { type: "start", extra: true },
      { type: "unknown" },
    ];
    for (const m of bad)
      expect(clientMessageSchema.safeParse(m).success, JSON.stringify(m)).toBe(false);
  });

  it("validates settings messages", () => {
    for (const pot of [true, false])
      expect(clientMessageSchema.safeParse({ type: "settings", pot }).success).toBe(true);
    for (const m of [
      { type: "settings" },
      { type: "settings", pot: "ja" },
      { type: "settings", foo: 1 },
      { type: "settings", pot: true, foo: 1 },
    ])
      expect(clientMessageSchema.safeParse(m).success, JSON.stringify(m)).toBe(false);
  });

  it("handles the pot in views and rooms", () => {
    expect(gameViewSchema.parse({ ...game, pot: 350 }).pot).toBe(350);
    expect(gameViewSchema.safeParse({ ...game, pot: -1 }).success).toBe(false);
    expect(gameViewSchema.safeParse({ ...game, pot: undefined }).success).toBe(false);
    expect(roomViewSchema.safeParse({ ...room, settings: {} }).success).toBe(false);
    const potEvent = { type: "taxPaid", playerId: "p1", square: 3, amount: 100 };
    expect(gameViewSchema.safeParse({ ...game, log: [{ seq: 1, event: potEvent }] }).success).toBe(
      false,
    );
  });

  it("covers the engine error codes and the protocol codes", () => {
    for (const code of [
      "STATE_UNSUPPORTED",
      "NOT_YOUR_TURN",
      "STALE_TURN",
      "NOT_PRESENT",
      "NOT_ENOUGH_MONEY",
      "UNKNOWN_SQUARE",
      "NOT_MORTGAGED",
      "BID_TOO_LOW",
      "NO_JAIL_CARD",
      "TRADE_PENDING",
      "INVALID_PARTNER",
      "INVALID_TRADE",
      "EMPTY_TRADE",
      "STALE_TRADE",
    ]) {
      expect(wsErrorCodeSchema.safeParse(code).success).toBe(true);
    }
    expect(wsErrorCodeSchema.safeParse("NOPE").success).toBe(false);
  });

  it("strips unknown fields from snapshots, so a secret never passes", () => {
    const parsed = serverMessageSchema.parse({
      type: "snapshot",
      view: { ...room, game: { ...game, secret: { decks: { testkarten: ["c1"] } } }, secret: 1 },
    });
    expect(JSON.stringify(parsed)).not.toContain("secret");
    expect(
      serverMessageSchema.safeParse({ type: "error", code: "STATE_UNSUPPORTED" }).success,
    ).toBe(true);
  });
});
