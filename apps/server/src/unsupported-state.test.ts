import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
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
const logLines: string[] = [];

beforeEach(async () => {
  dir = makeTmpDir();
  logLines.length = 0;
  srv = await startServer(`${dir}/db.sqlite`, {
    logger: { level: "info", stream: { write: (l: string) => void logLines.push(l) } },
  });
});
afterEach(async () => {
  clients.splice(0).forEach((c) => c.close());
  await srv.close();
  removeDir(dir);
});

async function startedRoom() {
  const host = await createRoom(srv, "Host");
  const guest = await joinRoom(srv, host.roomId, "Gast");
  const a = await TestClient.connect(srv, host);
  clients.push(a);
  await a.latestView();
  const b = await TestClient.connect(srv, guest);
  clients.push(b);
  await b.latestView();
  a.send({ type: "start" });
  await a.latestView((v) => v.status === "playing");
  return { host, a, b };
}

function saveUnsupportedState(roomId: string, status: "playing" | "finished") {
  const room = srv.store.getRoom(roomId)!;
  const state = JSON.parse(room.stateJson!) as Record<string, unknown>;
  srv.store.saveGame(roomId, status, { ...state, stateVersion: 999 }, Date.now());
}

describe("a stored state of another version", () => {
  it("ends the room cleanly with STATE_UNSUPPORTED and no state in the log", async () => {
    const { host, a } = await startedRoom();
    saveUnsupportedState(host.roomId, "playing");
    a.close();

    const c = await TestClient.connect(srv, host);
    clients.push(c);
    // loading the state for the snapshot ends the room
    expect(await c.latestView()).toMatchObject({
      status: "finished",
      game: null,
      endReason: "stateUnsupported",
    });

    // a reconnect shows the ended room straight away
    const d = await TestClient.connect(srv, host);
    clients.push(d);
    expect(await d.latestView()).toMatchObject({
      status: "finished",
      game: null,
      endReason: "stateUnsupported",
    });

    d.send({ type: "action", action: { type: "endTurn" } });
    await d.waitFor(() => d.messages.find((m) => m.type === "error" && m.code === "NOT_IN_GAME"));

    d.send({ type: "backToLobby" });
    const lobby = await d.latestView((v) => v.status === "lobby");
    expect(lobby).toMatchObject({ game: null, endReason: null, gameNo: 2 });

    const log = logLines.join("\n");
    expect(log).toContain("stored game state rejected");
    expect(log).not.toContain("positions");
    expect(log).not.toContain("playerOrder");
    expect(log).not.toContain("decks");
    expect(log).not.toContain(host.token);
  });

  it("reports STATE_UNSUPPORTED when an action loads an unsupported state", async () => {
    const { host, a } = await startedRoom();
    saveUnsupportedState(host.roomId, "playing");

    a.send({ type: "action", reqId: "action-unsupported", action: { type: "endTurn" } });

    expect(
      await a.waitFor(() =>
        a.messages.find(
          (m) =>
            m.type === "error" &&
            m.code === "STATE_UNSUPPORTED" &&
            m.reqId === "action-unsupported",
        ),
      ),
    ).toMatchObject({ type: "error", code: "STATE_UNSUPPORTED", reqId: "action-unsupported" });
    expect(
      await a.latestView((v) => v.status === "finished" && v.endReason === "stateUnsupported"),
    ).toMatchObject({
      game: null,
      endReason: "stateUnsupported",
    });
    expect(srv.store.getRoom(host.roomId)!.stateJson).toBeNull();
  });

  it("reports STATE_UNSUPPORTED when a host action loads an unsupported state", async () => {
    const { host, a } = await startedRoom();
    saveUnsupportedState(host.roomId, "playing");

    a.send({ type: "host", reqId: "host-unsupported", action: { type: "skipTurn", turn: 1 } });

    expect(
      await a.waitFor(() =>
        a.messages.find(
          (m) =>
            m.type === "error" && m.code === "STATE_UNSUPPORTED" && m.reqId === "host-unsupported",
        ),
      ),
    ).toMatchObject({ type: "error", code: "STATE_UNSUPPORTED", reqId: "host-unsupported" });
    expect(
      await a.latestView((v) => v.status === "finished" && v.endReason === "stateUnsupported"),
    ).toMatchObject({
      game: null,
      endReason: "stateUnsupported",
    });
    expect(srv.store.getRoom(host.roomId)!.stateJson).toBeNull();
  });

  it("rejects an unsupported finished state instead of returning to the lobby", async () => {
    const { host, a } = await startedRoom();
    const target = srv.store.getPlayers(host.roomId).find((p) => p.id !== host.playerId)!;
    a.send({ type: "host", action: { type: "removePlayer", playerId: target.id } });
    await a.latestView((v) => v.status === "finished");
    saveUnsupportedState(host.roomId, "finished");

    a.send({ type: "backToLobby" });

    expect(
      await a.waitFor(() =>
        a.messages.find((m) => m.type === "error" && m.code === "STATE_UNSUPPORTED"),
      ),
    ).toMatchObject({ type: "error", code: "STATE_UNSUPPORTED" });
    expect(
      await a.latestView((v) => v.status === "finished" && v.endReason === "stateUnsupported"),
    ).toMatchObject({
      game: null,
      endReason: "stateUnsupported",
    });
    expect(srv.store.getRoom(host.roomId)!.stateJson).toBeNull();
  });
});
