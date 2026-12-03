import { afterEach, describe, expect, it } from "vitest";
import { DEFAULT_BOARD_ID, STATE_VERSION, createSeededRng, getBoard } from "@kapitalist/engine";
import type { Rng } from "@kapitalist/engine";
import {
  type Identity,
  TestClient,
  type TestServer,
  createRoom,
  joinRoom,
  makeTmpDir,
  removeDir,
  startServer,
} from "./test-helpers.js";

let dir: string | undefined;
let srv: TestServer | undefined;
const clients: TestClient[] = [];

afterEach(async () => {
  clients.splice(0).forEach((c) => c.close());
  await srv?.close();
  srv = undefined;
  if (dir) removeDir(dir);
  dir = undefined;
});

const board = getBoard(DEFAULT_BOARD_ID)!;
const propertyIndexes = board.squares.flatMap((s, i) => (s.kind === "property" ? [i] : []));
const sqA = propertyIndexes[0]!;
const sqB = propertyIndexes[1]!;
const idOf = (index: number) => board.squares[index]!.id;

/** Seeded RNG whose next die faces can be forced; used for card draws. */
function forcedDice() {
  const base = createSeededRng(11);
  const queue: number[] = [];
  const rng: Rng = {
    int: (n) => (n === 6 && queue.length > 0 ? queue.shift()! - 1 : base.int(n)),
  };
  return { rng, force: (...faces: number[]) => queue.push(...faces) };
}

/** Three connected players in a started room; crafted states are written with `craft`. */
async function startedRoom(rng?: Rng) {
  dir = makeTmpDir();
  srv = await startServer(`${dir}/db.sqlite`, rng ? { rng } : {});
  const host = await createRoom(srv, "Host");
  const ids: Identity[] = [host];
  ids.push(await joinRoom(srv, host.roomId, "Gast1"));
  ids.push(await joinRoom(srv, host.roomId, "Gast2"));
  const cs: TestClient[] = [];
  for (const id of ids) {
    const c = await TestClient.connect(srv, id);
    clients.push(c);
    await c.latestView();
    cs.push(c);
  }
  cs[0]!.send({ type: "start" });
  await Promise.all(cs.map((c) => c.latestView((v) => v.status === "playing")));

  const craft = (patch: (s: any) => void) => {
    const room = srv!.store.getRoom(host.roomId)!;
    const state = JSON.parse(room.stateJson!);
    patch(state);
    state.stateVersion = STATE_VERSION;
    srv!.store.saveGame(host.roomId, "playing", state, Date.now());
    return state;
  };
  const clientOf = (playerId: string) => cs[ids.findIndex((i) => i.playerId === playerId)]!;
  return { ids, cs, craft, clientOf };
}

/** Sends an action and resolves with the next snapshot every client sees. */
async function act(cs: TestClient[], from: TestClient, action: unknown) {
  const seen = cs.map((c) => c.nextView());
  from.send({ type: "action", action });
  return Promise.all(seen);
}

async function nextError(c: TestClient, send: () => void) {
  const before = c.messages.length;
  send();
  return c.waitFor(
    () =>
      c.messages.slice(before).find((m) => m.type === "error") as
        { type: "error"; code: string; reqId?: string } | undefined,
  );
}

/** Crafts an auction in which the first player after the active one bids. */
function craftAuction(s: any, square: number, queue: number[] = []) {
  const order = s.playerOrder as string[];
  const active = s.activePlayerId as string;
  const first = order[(order.indexOf(active) + 1) % order.length]!;
  s.turnPhase = "auction";
  s.debts = [];
  s.resume = { type: "phase", phase: "end" };
  s.auction = { square, highBid: 0, highBidderId: null, bidderId: first, passedIds: [] };
  s.auctionQueue = queue;
  for (const p of order) s.money[p] = 1000;
  delete s.owners[idOf(square)];
  for (const q of queue) delete s.owners[idOf(q)];
}

describe("auctions, cards and Freibrief over WebSocket", () => {
  it("a non-active bidder bids, the active player is refused, then the winner pays", async () => {
    const { cs, craft, clientOf } = await startedRoom();
    const state = craft((s) => craftAuction(s, sqA));
    const active = state.activePlayerId as string;
    const bidder = state.auction.bidderId as string;
    expect(bidder).not.toBe(active);

    const err = await nextError(clientOf(active), () =>
      clientOf(active).send({
        type: "action",
        reqId: "a1",
        action: { type: "bid", amount: 50 },
      }),
    );
    expect(err).toMatchObject({ code: "NOT_YOUR_TURN", reqId: "a1" });

    const views = await act(cs, clientOf(bidder), { type: "bid", amount: 50 });
    for (const v of views) {
      expect(v.game!.auction).toMatchObject({ square: sqA, highBid: 50, highBidderId: bidder });
      expect(v.game!.auction!.bidderId).not.toBe(bidder);
      expect(v.game!.log.some((l) => l.event.type === "bidPlaced")).toBe(true);
    }
    // Everyone else passes, the high bidder wins.
    let last = views;
    while (last[0]!.game!.auction !== null) {
      const next = last[0]!.game!.auction!.bidderId;
      last = await act(cs, clientOf(next), { type: "passAuction" });
    }
    for (const v of last) {
      const g = v.game!;
      expect(g.owners[idOf(sqA)]).toBe(bidder);
      expect(g.money[bidder]).toBe(1000 - 50);
      expect(g.log.some((l) => l.event.type === "auctionWon")).toBe(true);
      expect(g.turnPhase).toBe("end");
    }
  });

  it("two queued bankruptcy auctions run one after the other", async () => {
    const { cs, craft, clientOf } = await startedRoom();
    const state = craft((s) => craftAuction(s, sqA, [sqB]));
    const bidder = state.auction.bidderId as string;
    let views = await act(cs, clientOf(bidder), { type: "bid", amount: 30 });
    while (views[0]!.game!.auction?.square === sqA) {
      views = await act(cs, clientOf(views[0]!.game!.auction.bidderId), {
        type: "passAuction",
      });
    }
    for (const v of views) {
      const g = v.game!;
      expect(g.owners[idOf(sqA)]).toBe(bidder);
      expect(g.auction).toMatchObject({ square: sqB, highBid: 0 });
      expect(g.auctionQueue).toEqual([]);
    }
    while (views[0]!.game!.auction !== null) {
      views = await act(cs, clientOf(views[0]!.game!.auction.bidderId), {
        type: "passAuction",
      });
    }
    for (const v of views) {
      expect(v.game!.owners[idOf(sqB)]).toBeUndefined();
      expect(v.game!.log.some((l) => l.event.type === "auctionEnded")).toBe(true);
    }
  });

  it("a card draw shows cardDrawn and deckCounts and leaks no secret", async () => {
    const { rng, force } = forcedDice();
    const { cs, craft, clientOf } = await startedRoom(rng);
    const cardSquare = board.squares.findIndex(
      (s) => s.kind === "card" && s.deckId === "stadtanzeiger",
    );
    const state = craft((s) => {
      const active = s.activePlayerId as string;
      s.turnPhase = "roll";
      s.debts = [];
      s.resume = null;
      s.positions[active] = cardSquare - 3;
      s.money[active] = 500;
      const deck = s.secret.decks.stadtanzeiger as string[];
      s.secret.decks.stadtanzeiger = [
        "sa-leserpreis",
        ...deck.filter((c) => c !== "sa-leserpreis"),
      ];
    });
    const active = state.activePlayerId as string;
    const before = (await clientOf(active).latestView()).game!.deckCounts.stadtanzeiger!;
    force(1, 2);
    const views = await act(cs, clientOf(active), { type: "rollDice" });
    for (const v of views) {
      const g = v.game!;
      expect(g.deckCounts.stadtanzeiger).toBe(before - 1);
      expect(g.money[active]).toBe(600);
      const drawn = g.log.find((l) => l.event.type === "cardDrawn")!.event as any;
      expect(drawn).toMatchObject({
        playerId: active,
        deckId: "stadtanzeiger",
        cardId: "sa-leserpreis",
      });
    }
    for (const c of cs) {
      for (const raw of c.raw) {
        expect(raw).not.toContain('"secret"');
        expect(raw).not.toContain('"decks"');
        expect(raw).not.toContain('"discards"');
      }
    }
  });

  it("collectFromEachPlayer opens debts that non-active debtors settle themselves", async () => {
    const { rng, force } = forcedDice();
    const { cs, craft, clientOf } = await startedRoom(rng);
    const cardSquare = board.squares.findIndex(
      (s) => s.kind === "card" && s.deckId === "stadtanzeiger",
    );
    const state = craft((s) => {
      const active = s.activePlayerId as string;
      s.turnPhase = "roll";
      s.debts = [];
      s.resume = null;
      s.positions[active] = cardSquare - 3;
      for (const p of s.playerOrder as string[]) s.money[p] = p === active ? 500 : 1000;
      const deck = s.secret.decks.stadtanzeiger as string[];
      s.secret.decks.stadtanzeiger = ["sa-flohmarkt", ...deck.filter((c) => c !== "sa-flohmarkt")];
    });
    const active = state.activePlayerId as string;
    force(1, 2);
    await act(cs, clientOf(active), { type: "rollDice" });
    const g = (await clientOf(active).latestView()).game!;
    const others = (state.playerOrder as string[]).filter((p) => p !== active);
    for (const o of others) expect(g.money[o]).toBe(1000 - 25);
    expect(g.money[active]).toBe(500 + 25 * others.length);
    expect(g.log.filter((l) => l.event.type === "cardPaid")).toHaveLength(others.length);
    expect(g.debts).toEqual([]);
  });

  it("collectFromEachPlayer with a poor debtor: the debtor acts, the active player is refused", async () => {
    const { rng, force } = forcedDice();
    const { cs, craft, clientOf } = await startedRoom(rng);
    const cardSquare = board.squares.findIndex(
      (s) => s.kind === "card" && s.deckId === "stadtanzeiger",
    );
    const state = craft((s) => {
      const active = s.activePlayerId as string;
      const poor = (s.playerOrder as string[]).find((p) => p !== active)!;
      s.turnPhase = "roll";
      s.debts = [];
      s.resume = null;
      s.positions[active] = cardSquare - 3;
      for (const p of s.playerOrder as string[]) s.money[p] = p === poor ? 5 : 1000;
      s.money[active] = 500;
      s.owners[idOf(sqA)] = poor;
      const deck = s.secret.decks.stadtanzeiger as string[];
      s.secret.decks.stadtanzeiger = ["sa-flohmarkt", ...deck.filter((c) => c !== "sa-flohmarkt")];
    });
    const active = state.activePlayerId as string;
    force(1, 2);
    const [afterRoll] = await act(cs, clientOf(active), { type: "rollDice" });
    const g = afterRoll!.game!;
    expect(g.turnPhase).toBe("debt");
    const debtor = g.debts[0]!.debtorId;
    expect(debtor).not.toBe(active);
    expect(g.debts[0]!.creditors).toEqual([{ playerId: active, amount: 25 }]);

    const err = await nextError(clientOf(active), () =>
      clientOf(active).send({ type: "action", reqId: "d1", action: { type: "payDebt" } }),
    );
    expect(err).toMatchObject({ code: "NOT_YOUR_TURN", reqId: "d1" });

    await act(cs, clientOf(debtor), { type: "mortgage", squareId: idOf(sqA) });
    const views = await act(cs, clientOf(debtor), { type: "payDebt" });
    for (const v of views) {
      expect(v.game!.money[debtor]).toBeGreaterThanOrEqual(0);
      expect(v.game!.debts.every((d) => d.debtorId !== debtor)).toBe(true);
    }
  });

  it("useJailCard frees the jailed player and puts the card back under its pile", async () => {
    const { cs, craft, clientOf } = await startedRoom();
    const jailSquare = board.squares.findIndex((s) => s.kind === "jail");
    const state = craft((s) => {
      const active = s.activePlayerId as string;
      s.turnPhase = "roll";
      s.debts = [];
      s.resume = null;
      s.positions[active] = jailSquare;
      s.jail[active] = 0;
      s.jailCards[active] = ["sa-freibrief"];
      s.secret.decks.stadtanzeiger = (s.secret.decks.stadtanzeiger as string[]).filter(
        (c) => c !== "sa-freibrief",
      );
      s.secret.discards.stadtanzeiger = (s.secret.discards.stadtanzeiger as string[]).filter(
        (c) => c !== "sa-freibrief",
      );
    });
    const active = state.activePlayerId as string;
    const before = state.secret.decks.stadtanzeiger.length as number;
    const views = await act(cs, clientOf(active), { type: "useJailCard" });
    for (const v of views) {
      const g = v.game!;
      expect(g.jail[active]).toBeUndefined();
      expect(g.jailCards[active]).toBeUndefined();
      expect(g.deckCounts.stadtanzeiger).toBe(before + 1);
      expect(g.log.some((l) => l.event.type === "jailCardUsed")).toBe(true);
    }
    const err = await nextError(clientOf(active), () =>
      clientOf(active).send({ type: "action", reqId: "j1", action: { type: "useJailCard" } }),
    );
    expect(err).toMatchObject({ code: "NO_JAIL_CARD", reqId: "j1" });
  });
});
