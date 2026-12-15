import { afterEach, beforeEach, describe, expect, it } from "vitest";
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
import type { RoomView } from "@kapitalist/shared";

let dir: string;
let srv: TestServer;
let dbPath: string;
const clients: TestClient[] = [];

async function connect(id: Identity, opts?: Parameters<typeof TestClient.connect>[2]) {
  const c = await TestClient.connect(srv, id, opts);
  clients.push(c);
  return c;
}

beforeEach(async () => {
  dir = makeTmpDir();
  dbPath = `${dir}/db.sqlite`;
  srv = await startServer(dbPath);
});
afterEach(async () => {
  clients.splice(0).forEach((c) => c.close());
  await srv.close();
  removeDir(dir);
});

/** Host + one joined player, both connected, game started. */
async function startedGame() {
  const host = await createRoom(srv, "Host");
  const guest = await joinRoom(srv, host.roomId, "Gast");
  const a = await connect(host);
  const b = await connect(guest);
  await a.latestView();
  await b.latestView();
  a.send({ type: "start" });
  const va = await a.nextView((v) => v.status === "playing");
  const vb = await b.latestView((v) => v.status === "playing");
  return { host, guest, a, b, va, vb };
}

function actorOf(view: RoomView, a: TestClient, b: TestClient, host: Identity) {
  return view.game!.activePlayerId === host.playerId ? { me: a, other: b } : { me: b, other: a };
}

const errorWith = (c: TestClient, code: string, reqId?: string) =>
  c.waitFor(() =>
    c.messages.find(
      (m) => m.type === "error" && m.code === code && (reqId === undefined || m.reqId === reqId),
    ),
  );

describe("hello and snapshots", () => {
  it("answers a valid hello with a full lobby snapshot", async () => {
    const host = await createRoom(srv, "Anna");
    const c = await connect(host);
    const view = await c.latestView();
    expect(view).toMatchObject({
      roomId: host.roomId,
      status: "lobby",
      version: 0,
      game: null,
      settings: { pot: false },
      endReason: null,
      you: { playerId: host.playerId, isHost: true },
    });
    expect(view.players).toEqual([
      {
        id: host.playerId,
        name: "Anna",
        seat: 0,
        isHost: true,
        connected: true,
        removed: false,
      },
    ]);
  });

  it("accepts a normalized room id in hello", async () => {
    const host = await createRoom(srv);
    const c = await TestClient.connect(srv, {
      ...host,
      roomId: `${host.roomId.slice(0, 3)}-${host.roomId.slice(3)}`.toLowerCase(),
    });
    clients.push(c);
    expect((await c.latestView()).roomId).toBe(host.roomId);
  });

  it("closes with 4001 only on a wrong token or unknown room", async () => {
    const host = await createRoom(srv);
    const wrong = await connect({ ...host, token: "nope" });
    expect(await wrong.closed()).toBe(4001);
    const unknown = await connect({ ...host, roomId: "ZZZZZZ" });
    expect(await unknown.closed()).toBe(4001);
  });

  it("closes with 4005 on a non-hello first message", async () => {
    const early = await TestClient.connect(srv);
    early.send({ type: "start" });
    clients.push(early);
    expect(await early.closed()).toBe(4005);
    expect(early.views()).toHaveLength(0);
  });

  it("closes a connection that sends no hello with a retryable code without counting a failure", async () => {
    await srv.close();
    srv = await startServer(dbPath, { helloTimeoutMs: 150, joinFailureLimit: 1 });
    const host = await createRoom(srv);
    const c = await TestClient.connect(srv);
    clients.push(c);
    expect(await c.closed()).toBe(4005);
    const wrong = await connect({ ...host, token: "nope" });
    expect(await wrong.closed()).toBe(4001);
    const blocked = await TestClient.connect(srv, host);
    clients.push(blocked);
    expect(await blocked.closed()).toBe(4003);
  });

  it("closes immediately with 1011 when hello authentication throws", async () => {
    const host = await createRoom(srv);
    const originalGetPlayers = srv.store.getPlayers.bind(srv.store);
    srv.store.getPlayers = () => {
      throw new Error("database failure");
    };
    const c = await connect(host);
    expect(await c.closed()).toBe(1011);
    expect(c.messages).toContainEqual({ type: "error", code: "INTERNAL" });
    srv.store.getPlayers = originalGetPlayers;
  });

  it("tells presence changes to others with an unchanged version", async () => {
    const host = await createRoom(srv, "Host");
    const guest = await joinRoom(srv, host.roomId, "Gast");
    const a = await connect(host);
    const first = await a.latestView();
    expect(first.players.find((p) => p.id === guest.playerId)?.connected).toBe(false);
    const b = await connect(guest);
    const joined = await a.nextView((v) => v.players.every((p) => p.connected));
    expect(joined.version).toBe(first.version);
    b.close();
    const left = await a.nextView(
      (v) => !v.players.find((p) => p.id === guest.playerId)!.connected,
    );
    expect(left.version).toBe(first.version);
  });

  it("lets the newest connection of an identity replace the old one", async () => {
    const host = await createRoom(srv, "Host");
    const guest = await joinRoom(srv, host.roomId, "Gast");
    const b = await connect(guest);
    const a1 = await connect(host);
    await a1.latestView();
    const a2 = await connect(host);
    expect(await a1.closed()).toBe(4002);
    const view = await a2.latestView();
    expect(view.players.find((p) => p.id === host.playerId)?.connected).toBe(true);
    // the other player never saw the host as disconnected after the replacement settled
    await new Promise((r) => setTimeout(r, 100));
    const last = (await b.latestView()).players.find((p) => p.id === host.playerId);
    expect(last?.connected).toBe(true);
  });

  it("answers invalid messages with BAD_MESSAGE and keeps the connection", async () => {
    const host = await createRoom(srv);
    const c = await connect(host);
    await c.latestView();
    c.send({ type: "nope" });
    c.send({ type: "hello", roomId: host.roomId, token: host.token });
    c.socket.send("not json");
    await c.waitFor(() =>
      c.messages.filter((m) => m.type === "error").length >= 3 ? true : undefined,
    );
    expect(
      c.messages
        .filter((m) => m.type === "error")
        .every((m) => m.type === "error" && m.code === "BAD_MESSAGE"),
    ).toBe(true);
    expect(c.closeCode).toBeUndefined();
  });

  it("closes an authenticated connection after its message burst exceeds the limit", async () => {
    const host = await createRoom(srv);
    const c = await connect(host);
    await c.latestView();
    for (let i = 0; i < 21; i++) c.send({ type: "nope" });
    expect(await c.closed()).toBe(4003);
    expect(c.messages).toContainEqual({ type: "error", code: "RATE_LIMITED" });
  });
});

describe("start and actions", () => {
  it("allows only the host to start, with at least 2 players", async () => {
    const host = await createRoom(srv, "Host");
    const a = await connect(host);
    await a.latestView();
    a.send({ type: "start" });
    await errorWith(a, "NOT_ENOUGH_PLAYERS");
    const guest = await joinRoom(srv, host.roomId, "Gast");
    const b = await connect(guest);
    await b.latestView();
    b.send({ type: "start" });
    await errorWith(b, "NOT_HOST");
    a.send({ type: "action", reqId: "r0", action: { type: "rollDice" } });
    await errorWith(a, "NOT_IN_GAME", "r0");
  });

  it("starts the game: every player gets an own snapshot, all tokens on square 0", async () => {
    const { va, vb } = await startedGame();
    expect(va.version).toBe(vb.version);
    expect(va.version).toBeGreaterThan(0);
    expect(va.you.playerId).not.toBe(vb.you.playerId);
    expect(va.status).toBe("playing");
    expect(Object.values(va.game!.positions)).toEqual([0, 0]);
    expect(Object.values(va.game!.money)).toEqual([1500, 1500]);
    expect(va.game!.turnPhase).toBe("roll");
    expect(va.game).toEqual(vb.game ? { ...vb.game, allowed: va.game!.allowed } : null);
  });

  it("plays a roll and an end of turn; the version rises by one per action", async () => {
    const { host, a, b, va } = await startedGame();
    const { me, other } = actorOf(va, a, b, host);
    const clientA = a;
    const clientB = b;

    other.send({ type: "action", reqId: "x2", action: { type: "rollDice" } });
    await errorWith(other, "NOT_YOUR_TURN", "x2");
    me.send({ type: "action", reqId: "x1", action: { type: "endTurn" } });
    await errorWith(me, "WRONG_PHASE", "x1");

    // Drive by the allowed flags until the turn can be ended; every accepted action adds exactly 1.
    let view = va;
    let guard = 0;
    while (!view.game!.allowed.endTurn) {
      if (++guard > 10) throw new Error("no end of turn reached");
      const a = view.game!.allowed;
      const type = a.buyProperty || a.declineProperty ? "declineProperty" : "rollDice";
      const before = view.version;
      me.send({ type: "action", action: { type } });
      view = await me.nextView((v) => v.version === before + 1);
      // A declined offer starts an auction: the bidder passes until it ends (nobody bids).
      while (view.game!.turnPhase === "auction") {
        if (++guard > 20) throw new Error("auction does not end");
        const bidderClient = view.game!.auction!.bidderId === host.playerId ? clientA : clientB;
        const pv = view.version;
        bidderClient.send({ type: "action", action: { type: "passAuction" } });
        view = await me.nextView((v) => v.version > pv);
      }
      if (type === "rollDice") {
        const roll = view.game!.lastRoll!;
        expect(roll.total).toBe(roll.dice[0] + roll.dice[1]);
        expect(view.game!.positions[roll.playerId]).toBe(roll.to);
      }
    }
    const before = view.version;
    const turn = view.game!.turn;
    me.send({ type: "action", action: { type: "endTurn" } });
    const ended = await me.nextView((v) => v.game!.turn === turn + 1);
    expect(ended.version).toBe(before + 1);
    expect(ended.game!.activePlayerId).not.toBe(va.game!.activePlayerId);
    expect(ended.game!.turnPhase).toBe("roll");
    const otherView = await other.latestView((v) => v.game?.turn === turn + 1);
    expect(otherView.version).toBe(ended.version);
  });

  it("rejects a settings message without a field and leaves the connection open", async () => {
    const host = await createRoom(srv, "Host");
    const a = await connect(host);
    await a.latestView();
    a.send({ type: "settings" });
    await errorWith(a, "BAD_MESSAGE");
    expect(a.closeCode).toBeUndefined();
  });
});

describe("secrets on the wire", () => {
  it("never sends the word secret, a token or a token hash to a client", async () => {
    const { host, guest, a, b, va } = await startedGame();
    const { me } = actorOf(va, a, b, host);
    me.send({ type: "action", action: { type: "rollDice" } });
    await me.nextView((v) => v.game!.lastRoll !== null);
    const hashes = srv.store.getPlayers(host.roomId).map((p) => p.tokenHash);
    for (const client of [a, b])
      for (const line of client.raw) {
        expect(line).not.toContain("secret");
        for (const s of [host.token, guest.token, ...hashes]) expect(line).not.toContain(s);
      }
  });
});

describe("reconnect and restart", () => {
  it("gives a reconnecting client the same version and content", async () => {
    const { host, a, b } = await startedGame();
    const before = await a.latestView();
    a.close();
    await a.closed();
    await b.nextView((v) => !v.players.find((p) => p.id === host.playerId)!.connected);
    const a2 = await connect(host);
    const after = await a2.latestView();
    expect(after).toEqual(before);
  });

  it("survives a server restart on the same database file", async () => {
    const { host, guest, a, b, va } = await startedGame();
    const { me } = actorOf(va, a, b, host);
    me.send({ type: "action", action: { type: "rollDice" } });
    const played = await me.nextView((v) => v.game!.lastRoll !== null);
    clients.splice(0).forEach((c) => c.close());
    await srv.close();

    srv = await startServer(dbPath);
    const back = await connect(guest);
    const view = await back.latestView();
    expect(view.status).toBe("playing");
    expect(view.version).toBe(played.version);
    expect(view.game!.positions).toEqual(played.game!.positions);
    expect(view.game!.turnPhase).toBe(played.game!.turnPhase);
    expect(view.game!.money).toEqual(played.game!.money);
    expect(view.game!.owners).toEqual(played.game!.owners);
    expect(view.players.find((p) => p.id === host.playerId)?.connected).toBe(false);
  });
});

describe("heartbeat", () => {
  it("drops a connection that never answers pings and marks the player absent", async () => {
    await srv.close();
    srv = await startServer(dbPath, { heartbeatIntervalMs: 40 });
    const host = await createRoom(srv, "Host");
    const guest = await joinRoom(srv, host.roomId, "Gast");
    const a = await connect(host);
    await a.latestView();
    const mute = await connect(guest, { autoPong: false });
    await mute.latestView();
    await a.waitFor(() => a.views().find((v) => v.players.every((p) => p.connected)));
    expect(await mute.closed(2000)).toBeTypeOf("number");
    const gone = await a.nextView(
      (v) => !v.players.find((p) => p.id === guest.playerId)!.connected,
    );
    expect(gone.players.find((p) => p.id === host.playerId)?.connected).toBe(true);
  });

  it("keeps connections that answer pings", async () => {
    await srv.close();
    srv = await startServer(dbPath, { heartbeatIntervalMs: 40 });
    const host = await createRoom(srv);
    const a = await connect(host);
    await a.latestView();
    await new Promise((r) => setTimeout(r, 300));
    expect(a.closeCode).toBeUndefined();
  });
});
