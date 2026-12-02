import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hashToken } from "./crypto.js";
import { IDLE_MS, sweepIdleRooms } from "./sweeper.js";
import {
  type Identity,
  TestClient,
  type TestServer,
  createRoom,
  joinRoom,
  makeTmpDir,
  post,
  removeDir,
  startServer,
} from "./test-helpers.js";

// The cleanup of idle rooms through the whole app, with a steerable clock; nothing waits for real time.

const H = 60 * 60 * 1000;
let dir: string;
let dbPath: string;
let srv: TestServer | undefined;
const clients: TestClient[] = [];
const logLines: string[] = [];
let clock = 1_000_000;

beforeEach(() => {
  dir = makeTmpDir();
  dbPath = `${dir}/db.sqlite`;
  logLines.length = 0;
  clock = 1_000_000;
});
afterEach(async () => {
  vi.useRealTimers();
  clients.splice(0).forEach((c) => c.close());
  await srv?.close();
  srv = undefined;
  removeDir(dir);
});

const boot = async (extra = {}) =>
  (srv = await startServer(dbPath, {
    now: () => clock,
    logger: { level: "info", stream: { write: (l: string) => void logLines.push(l) } },
    ...extra,
  }));
async function connect(id: Identity): Promise<TestClient> {
  const c = await TestClient.connect(srv!, id);
  clients.push(c);
  await c.latestView();
  return c;
}
const activity = (roomId: string): number | undefined => srv!.store.getRoom(roomId)?.lastActivityAt;
const sweep = (maxIdleMs = IDLE_MS) =>
  sweepIdleRooms({ store: srv!.store, hub: srv!.hub, now: () => clock, maxIdleMs });

describe("sweeping with live connections", () => {
  it("a room with a connection is never idle; the clock restarts when it ends", async () => {
    await boot();
    const host = await createRoom(srv!, "Anna");
    const other = await createRoom(srv!, "Bert");
    const c = await connect(host);
    clock += 49 * H;
    expect(sweep()).toBe(1); // Bert's room only
    expect(srv!.store.getRoom(other.roomId)).toBeUndefined();
    expect(srv!.store.getRoom(host.roomId)).toBeDefined();
    clock += 100 * H;
    expect(sweep()).toBe(0);
    const endedAt = clock;
    c.close();
    await vi.waitFor(() => expect(activity(host.roomId)).toBe(endedAt));
    clock = endedAt + 47 * H;
    expect(sweep()).toBe(0);
    clock = endedAt + 49 * H;
    expect(sweep()).toBe(1);
    expect(srv!.store.getRoom(host.roomId)).toBeUndefined();
  });

  it("a deleted room is gone for everybody: join is ROOM_NOT_FOUND, hello is refused with 4001", async () => {
    await boot();
    const host = await createRoom(srv!, "Anna");
    clock += 49 * H;
    sweep();
    expect(
      (await post(`${srv!.base}/api/rooms/${host.roomId}/join`, { name: "Zoe" })).body.error.code,
    ).toBe("ROOM_NOT_FOUND");
    const c = await TestClient.connect(srv!, host);
    clients.push(c);
    expect(await c.closed()).toBe(4001);
    expect(c.messages.map((m) => (m.type === "error" ? m.code : m.type))).toEqual([
      "NOT_AUTHENTICATED",
    ]);
  });
});

describe("what counts as activity", () => {
  it("every path sets the idle clock: create, join, hello, close, start, action, host actions, back to the lobby", async () => {
    await boot();
    clock = 5_000_000;
    const host = await createRoom(srv!, "Anna");
    expect(activity(host.roomId)).toBe(5_000_000);
    clock += H;
    const ben = await joinRoom(srv!, host.roomId, "Ben");
    expect(activity(host.roomId)).toBe(clock);
    clock += H;
    const a = await connect(host); // hello
    expect(activity(host.roomId)).toBe(clock);
    const b = await connect(ben);
    clock += H;
    a.send({ type: "start" });
    await a.nextView((v) => v.status === "playing");
    expect(activity(host.roomId)).toBe(clock);
    const g = await a.latestView();
    const active = g.game!.activePlayerId === host.playerId ? a : b;
    clock += H;
    active.send({ type: "action", action: { type: "rollDice" } });
    await a.nextView((v) => v.game!.lastRoll !== null);
    expect(activity(host.roomId)).toBe(clock);
    clock += H;
    a.send({ type: "host", action: { type: "skipTurn", turn: g.game!.turn } });
    await a.nextView((v) => v.game!.turn === g.game!.turn + 1);
    expect(activity(host.roomId)).toBe(clock);
    clock += H;
    a.send({ type: "host", action: { type: "removePlayer", playerId: ben.playerId } });
    await a.nextView((v) => v.status === "finished");
    expect(activity(host.roomId)).toBe(clock);
    clock += H;
    a.send({ type: "backToLobby" });
    await a.nextView((v) => v.status === "lobby");
    expect(activity(host.roomId)).toBe(clock);
    clock += H;
    const ended = clock;
    a.close();
    await vi.waitFor(() => expect(activity(host.roomId)).toBe(ended));
  });

  it("a lobby removal counts too", async () => {
    await boot();
    const host = await createRoom(srv!, "Anna");
    const ben = await joinRoom(srv!, host.roomId, "Ben");
    const a = await connect(host);
    clock += 3 * H;
    a.send({ type: "host", action: { type: "removePlayer", playerId: ben.playerId } });
    await a.nextView((v) => v.players.length === 1);
    expect(activity(host.roomId)).toBe(clock);
  });
});

describe("startup, timer and logs", () => {
  it("sweeps at the start, before the first request; the time the server did not run counts as idle", async () => {
    await boot();
    const host = await createRoom(srv!, "Anna");
    await srv!.close();
    srv = undefined;
    clock += 50 * H; // the server was down for 50 hours
    await boot();
    expect(srv!.store.getRoom(host.roomId)).toBeUndefined();
    expect(logLines.join("\n")).toContain("idle rooms removed");
    // a restart inside the 48 hours extends nothing and deletes nothing
    const again = await createRoom(srv!, "Zoe");
    await srv!.close();
    srv = undefined;
    clock += 47 * H;
    await boot();
    expect(srv!.store.getRoom(again.roomId)).toBeDefined();
    await srv!.close();
    srv = undefined;
    clock += 2 * H; // 49 hours after the last activity: gone although the server restarted in between
    await boot();
    expect(srv!.store.getRoom(again.roomId)).toBeUndefined();
  });

  it("the log holds only a number: no room code, name, token or state", async () => {
    await boot();
    const r = await createRoom(srv!, "Annabelle");
    const g = await joinRoom(srv!, r.roomId, "Bertram");
    await srv!.close();
    srv = undefined;
    logLines.length = 0;
    clock += 49 * H;
    await boot(); // the sweep at the start deletes the room and logs
    const log = logLines.join("\n");
    expect(log).toContain("idle rooms removed");
    expect(log).toMatch(/"deleted":1\b/);
    for (const secret of [r.roomId, "Annabelle", "Bertram", r.token, g.token, hashToken(r.token)]) {
      expect(log, secret).not.toContain(secret);
    }
  });

  it("the app sweeps through its timer and onClose ends it", async () => {
    vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
    await boot({ sweepIntervalMs: 1000 });
    const host = await createRoom(srv!, "Anna");
    clock += 49 * H;
    await vi.advanceTimersByTimeAsync(1000);
    expect(srv!.store.getRoom(host.roomId)).toBeUndefined();
    const timers = vi.getTimerCount();
    await srv!.close();
    srv = undefined;
    expect(vi.getTimerCount()).toBeLessThan(timers);
    await vi.advanceTimersByTimeAsync(10_000); // a live timer would now hit the closed database and throw
  });
});
