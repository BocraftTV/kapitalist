import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DEFAULT_BOARD_ID, STATE_VERSION, getBoard } from "@kapitalist/engine";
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

let dir: string;
let srv: TestServer;
const clients: TestClient[] = [];

beforeEach(async () => {
  dir = makeTmpDir();
  srv = await startServer(`${dir}/db.sqlite`);
});
afterEach(async () => {
  clients.splice(0).forEach((c) => c.close());
  await srv.close();
  removeDir(dir);
});

const board = getBoard(DEFAULT_BOARD_ID)!;
const altstadt = board.squares.flatMap((s) =>
  s.kind === "property" && s.groupId === "altstadt" ? [s.id] : [],
);
const hafen = board.squares.flatMap((s) =>
  s.kind === "property" && s.groupId === "hafenviertel" ? [s.id] : [],
);

/** Three connected players in a started room; `craft` rewrites the stored state. */
async function startedRoom() {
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
    const room = srv.store.getRoom(host.roomId)!;
    const state = JSON.parse(room.stateJson!);
    patch(state);
    state.stateVersion = STATE_VERSION;
    srv.store.saveGame(host.roomId, "playing", state, Date.now());
    return state;
  };
  return { ids, cs, craft };
}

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

/** A is active and owns a mortgaged altstadt square; B owns a hafen square; C is a bystander. */
async function tradeRoom() {
  const room = await startedRoom();
  const state = room.craft((s) => {
    s.turnPhase = "roll";
    s.debts = [];
    s.resume = null;
    s.trade = null;
    const a = s.activePlayerId as string;
    const [b, c] = s.playerOrder.filter((p: string) => p !== a);
    s.owners[altstadt[0]!] = a;
    s.mortgaged = [altstadt[0]!];
    s.owners[hafen[0]!] = b;
    for (const p of [a, b, c]) s.money[p] = 1000;
  });
  const a = state.activePlayerId as string;
  const [b, c] = state.playerOrder.filter((p: string) => p !== a) as string[];
  const idx = (p: string) => room.ids.findIndex((i) => i.playerId === p);
  return {
    ...room,
    a,
    b: b!,
    c: c!,
    ca: room.cs[idx(a)]!,
    cb: room.cs[idx(b!)]!,
    cc: room.cs[idx(c!)]!,
  };
}

const proposal = (b: string) => ({
  type: "proposeTrade",
  partnerId: b,
  offer: { money: 100, squares: [altstadt[0]], jailCards: 0 },
  request: { money: 0, squares: [hafen[0]], jailCards: 0 },
});

describe("trading over WebSocket", () => {
  it("a complete trade: offer, refusals, accept with interest", async () => {
    const t = await tradeRoom();
    const [first] = await act(t.cs, t.ca, proposal(t.b));
    const v0 = first!.version;
    for (const [i, c] of t.cs.entries()) {
      const v = i === 0 ? first! : await c.latestView();
      expect(v.game!.turnPhase).toBe("trade");
      expect(v.game!.trade).toMatchObject({ fromId: t.a, toId: t.b });
    }
    const views = new Map(
      await Promise.all(t.cs.map(async (c) => [c, await c.latestView()] as const)),
    );
    expect(views.get(t.cb)!.game!.allowed.acceptTrade).toBe(true);
    expect(views.get(t.cb)!.game!.allowed.withdrawTrade).toBe(false);
    expect(views.get(t.ca)!.game!.allowed.withdrawTrade).toBe(true);
    expect(views.get(t.ca)!.game!.allowed.acceptTrade).toBe(false);
    expect(views.get(t.cc)!.game!.allowed.acceptTrade).toBe(false);
    const tradeId = first!.game!.trade!.id;
    const interest = first!.game!.trade!.interest;

    const others = [t.ca, t.cb];
    const counts = others.map((c) => c.messages.length);
    const e1 = await nextError(t.cc, () =>
      t.cc.send({ type: "action", reqId: "c", action: { type: "acceptTrade", tradeId } }),
    );
    expect(e1.code).toBe("NOT_YOUR_TURN");
    await new Promise((r) => setTimeout(r, 100));
    others.forEach((c, i) => expect(c.messages.length).toBe(counts[i]));

    const e2 = await nextError(t.ca, () =>
      t.ca.send({ type: "action", action: { type: "rollDice" } }),
    );
    expect(e2.code).toBe("TRADE_PENDING");
    const e3 = await nextError(t.cb, () =>
      t.cb.send({ type: "action", action: { type: "acceptTrade", tradeId: tradeId + 1 } }),
    );
    expect(e3.code).toBe("STALE_TRADE");

    const after = await act(t.cs, t.cb, { type: "acceptTrade", tradeId });
    for (const v of after) {
      const g = v.game!;
      expect(v.version).toBe(v0 + 1);
      expect(g.turnPhase).toBe("roll");
      expect(g.trade).toBeNull();
      expect(g.owners[altstadt[0]!]).toBe(t.b);
      expect(g.owners[hafen[0]!]).toBe(t.a);
      expect(g.money[t.a]).toBe(1000 - 100 - interest.from);
      expect(g.money[t.b]).toBe(1000 + 100 - interest.to);
      expect(interest.to).toBeGreaterThan(0);
      const types = g.log.map((l) => l.event.type);
      expect(types).toContain("tradeAccepted");
      expect(types).toContain("mortgageInterestPaid");
    }
  });

  it("decline and withdraw close the offer and keep the owners", async () => {
    const t = await tradeRoom();
    const [p1] = await act(t.cs, t.ca, proposal(t.b));
    const declined = await act(t.cs, t.cb, {
      type: "declineTrade",
      tradeId: p1!.game!.trade!.id,
    });
    for (const v of declined) {
      expect(v.game!.turnPhase).toBe("roll");
      expect(v.game!.trade).toBeNull();
      expect(v.game!.owners[altstadt[0]!]).toBe(t.a);
      expect(v.game!.log.some((l) => l.event.type === "tradeDeclined")).toBe(true);
    }
    await act(t.cs, t.ca, proposal(t.b));
    const withdrawn = await act(t.cs, t.ca, { type: "withdrawTrade" });
    for (const v of withdrawn) {
      expect(v.game!.turnPhase).toBe("roll");
      expect(v.game!.trade).toBeNull();
      expect(v.game!.log.some((l) => l.event.type === "tradeWithdrawn")).toBe(true);
    }
  });

  it("host skipTurn during an offer lapses only the offer", async () => {
    const t = await tradeRoom();
    const [p] = await act(t.cs, t.ca, proposal(t.b));
    const seen = t.cs.map((c) => c.nextView());
    t.cs[0]!.send({ type: "host", action: { type: "skipTurn", turn: p!.game!.turn } });
    for (const v of await Promise.all(seen)) {
      expect(v.game!.trade).toBeNull();
      expect(v.game!.activePlayerId).toBe(t.a);
      expect(v.game!.turnPhase).not.toBe("trade");
      expect(v.game!.log.some((l) => l.event.type === "tradeLapsed")).toBe(true);
    }
  });

  it("a debtor who is not on turn trades, then pays the debt", async () => {
    const t = await tradeRoom();
    t.craft((s) => {
      s.turnPhase = "debt";
      s.resume = { type: "phase", phase: "end" };
      s.mortgaged = [];
      s.owners[altstadt[0]!] = t.b;
      s.owners[hafen[0]!] = t.c;
      s.debts = [{ debtorId: t.b, creditors: [{ playerId: t.a, amount: 70 }], reason: "rent" }];
      s.money[t.a] = 500;
      s.money[t.b] = 30;
      s.money[t.c] = 500;
    });
    const [p] = await act(t.cs, t.cb, {
      type: "proposeTrade",
      partnerId: t.c,
      offer: { money: 0, squares: [altstadt[0]], jailCards: 0 },
      request: { money: 100, squares: [], jailCards: 0 },
    });
    expect(p!.game!.turnPhase).toBe("trade");
    const e = await nextError(t.ca, () =>
      t.ca.send({ type: "action", action: { type: "withdrawTrade" } }),
    );
    expect(e.code).toBe("NOT_YOUR_TURN");
    const done = await act(t.cs, t.cc, { type: "acceptTrade", tradeId: p!.game!.trade!.id });
    for (const v of done) {
      expect(v.game!.turnPhase).toBe("debt");
      expect(v.game!.money[t.b]).toBe(130);
      expect(v.game!.owners[altstadt[0]!]).toBe(t.c);
    }
    const paid = await act(t.cs, t.cb, { type: "payDebt" });
    for (const v of paid) {
      expect(v.game!.debts).toEqual([]);
      expect(v.game!.money[t.b]).toBe(60);
      expect(v.game!.turnPhase).toBe("end");
    }
  });
});
