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

async function lobby() {
  const host: Identity = await createRoom(srv, "Host");
  const guest: Identity = await joinRoom(srv, host.roomId, "Gast");
  const c: TestClient[] = [];
  for (const id of [host, guest]) {
    const client = await TestClient.connect(srv, id);
    clients.push(client);
    await client.latestView();
    c.push(client);
  }
  return { host, c, roomId: host.roomId };
}

const errorCodes = (c: TestClient) =>
  c.messages.flatMap((m) => (m.type === "error" ? [m.code] : []));

describe("variant pot: lobby setting", () => {
  it("a new room has pot off", async () => {
    const t = await lobby();
    expect((await t.c[0]!.latestView()).settings).toEqual({ pot: false });
  });

  it("the host switches the pot on and everybody gets a newer snapshot", async () => {
    const t = await lobby();
    const before = (await t.c[1]!.latestView()).version;
    t.c[0]!.send({ type: "settings", pot: true });
    for (const c of t.c) {
      const v = await c.latestView((x) => x.settings.pot === true);
      expect(v.version).toBeGreaterThan(before);
    }
  });

  it("a non-host gets NOT_HOST and nothing changes", async () => {
    const t = await lobby();
    const before = JSON.stringify(srv.store.getRoom(t.roomId));
    t.c[1]!.send({ type: "settings", pot: true });
    await t.c[1]!.waitFor(() => (errorCodes(t.c[1]!).length > 0 ? true : undefined));
    expect(errorCodes(t.c[1]!)).toEqual(["NOT_HOST"]);
    expect(JSON.stringify(srv.store.getRoom(t.roomId))).toBe(before);
  });

  it("corrupt stored settings fall back to the defaults", async () => {
    const t = await lobby();
    srv.store.setSettings(t.roomId, { foo: 1 }, Date.now());
    t.c[0]!.send({ type: "settings", pot: false });
    expect((await t.c[0]!.latestView((v) => v.settings.pot === false)).settings).toEqual({
      pot: false,
    });
  });
});

describe("variant pot: game", () => {
  it("copies the setting into the rules; the pot starts empty and is visible to everybody", async () => {
    const t = await lobby();
    t.c[0]!.send({ type: "settings", pot: true });
    await t.c[0]!.latestView((v) => v.settings.pot === true);
    t.c[0]!.send({ type: "start" });
    for (const c of t.c) {
      const v = await c.latestView((x) => x.status === "playing");
      expect(v.game!.pot).toBe(0);
      expect(v.settings.pot).toBe(true);
    }
    const state = JSON.parse(srv.store.getRoom(t.roomId)!.stateJson!) as {
      rules: { pot: boolean };
    };
    expect(state.rules.pot).toBe(true);
  });

  it("settings during a game give NOT_IN_LOBBY", async () => {
    const t = await lobby();
    t.c[0]!.send({ type: "start" });
    await t.c[0]!.latestView((v) => v.status === "playing");
    t.c[0]!.send({ type: "settings", pot: true });
    await t.c[0]!.waitFor(() => (errorCodes(t.c[0]!).length > 0 ? true : undefined));
    expect(errorCodes(t.c[0]!)).toEqual(["NOT_IN_LOBBY"]);
  });

  it("without the setting the view has pot null", async () => {
    const t = await lobby();
    t.c[0]!.send({ type: "start" });
    for (const c of t.c) {
      const v = await c.latestView((x) => x.status === "playing");
      expect(v.game!.pot).toBeNull();
      expect(v.settings.pot).toBe(false);
    }
  });
});
