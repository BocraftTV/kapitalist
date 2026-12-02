import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { RoomView } from "@kapitalist/shared";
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

/** A room with `n` connected players (index 0 is the host); started if `start` is set. */
async function table(n: number, start: boolean) {
  const ids: Identity[] = [await createRoom(srv, "Host")];
  for (let i = 1; i < n; i++) ids.push(await joinRoom(srv, ids[0]!.roomId, `Gast${i}`));
  const c: TestClient[] = [];
  for (const id of ids) {
    const client = await TestClient.connect(srv, id);
    clients.push(client);
    await client.latestView();
    c.push(client);
  }
  if (start) {
    c[0]!.send({ type: "start" });
    for (const client of c) await client.latestView((v) => v.status === "playing");
  }
  return { ids, c, roomId: ids[0]!.roomId };
}

const errorCodes = (c: TestClient) =>
  c.messages.flatMap((m) => (m.type === "error" ? [m.code] : []));
const waitErrors = async (c: TestClient, count: number) => {
  await c.waitFor(() => (errorCodes(c).length >= count ? true : undefined));
  return errorCodes(c);
};
const view = (c: TestClient, pred: (v: RoomView) => boolean = () => true) => c.latestView(pred);

describe("host rights", () => {
  it("a non-host gets NOT_HOST for every host message and nothing changes", async () => {
    const t = await table(3, true);
    const before = JSON.stringify(srv.store.getRoom(t.roomId));
    const guest = t.c[1]!;
    guest.send({ type: "host", reqId: "a", action: { type: "skipTurn", turn: 1 } });
    guest.send({
      type: "host",
      reqId: "b",
      action: { type: "removePlayer", playerId: t.ids[2]!.playerId },
    });
    guest.send({
      type: "host",
      reqId: "c",
      action: { type: "transferHost", playerId: t.ids[2]!.playerId },
    });
    guest.send({ type: "backToLobby" });
    expect(await waitErrors(guest, 4)).toEqual(["NOT_HOST", "NOT_HOST", "NOT_HOST", "NOT_HOST"]);
    expect(JSON.stringify(srv.store.getRoom(t.roomId))).toBe(before);
  });
});

describe("lobby", () => {
  it("removing a player deletes the row and closes the connection with 4004", async () => {
    const t = await table(3, false);
    t.c[0]!.send({
      type: "host",
      action: { type: "removePlayer", playerId: t.ids[1]!.playerId },
    });
    expect(await t.c[1]!.closed()).toBe(4004);
    const v = await view(t.c[0]!, (x) => x.players.length === 2);
    expect(v.players.map((p) => p.id)).toEqual([t.ids[0]!.playerId, t.ids[2]!.playerId]);
    expect(srv.store.getPlayers(t.roomId).some((p) => p.id === t.ids[1]!.playerId)).toBe(false);
  });

  it("the host cannot remove themselves", async () => {
    const t = await table(2, false);
    t.c[0]!.send({
      type: "host",
      reqId: "x",
      action: { type: "removePlayer", playerId: t.ids[0]!.playerId },
    });
    expect(await waitErrors(t.c[0]!, 1)).toEqual(["CANNOT_REMOVE_SELF"]);
    expect(srv.store.getPlayers(t.roomId)).toHaveLength(2);
  });
});

describe("transferHost", () => {
  it("rejects a player who is not connected, then the host themselves, then succeeds", async () => {
    const t = await table(2, false);
    const away = await joinRoom(srv, t.roomId, "Weg");
    t.c[0]!.send({ type: "host", action: { type: "transferHost", playerId: away.playerId } });
    t.c[0]!.send({
      type: "host",
      action: { type: "transferHost", playerId: t.ids[0]!.playerId },
    });
    expect(await waitErrors(t.c[0]!, 2)).toEqual(["NOT_PRESENT", "ALREADY_HOST"]);
    t.c[0]!.send({
      type: "host",
      action: { type: "transferHost", playerId: t.ids[1]!.playerId },
    });
    const v = await view(t.c[1]!, (x) => x.you.isHost);
    expect(v.players.find((p) => p.id === t.ids[1]!.playerId)?.isHost).toBe(true);
    expect((await view(t.c[0]!, (x) => !x.you.isHost)).you.isHost).toBe(false);
  });
});

describe("in-game host actions", () => {
  it("skipTurn with a stale turn is rejected, the current turn passes the turn on", async () => {
    const t = await table(2, true);
    const v0 = await view(t.c[0]!);
    t.c[0]!.send({
      type: "host",
      reqId: "s",
      action: { type: "skipTurn", turn: v0.game!.turn + 5 },
    });
    expect(await waitErrors(t.c[0]!, 1)).toEqual(["STALE_TURN"]);
    t.c[0]!.send({ type: "host", action: { type: "skipTurn", turn: v0.game!.turn } });
    const v1 = await t.c[0]!.nextView((x) => x.game?.turn === v0.game!.turn + 1);
    expect(v1.game!.activePlayerId).not.toBe(v0.game!.activePlayerId);
  });

  it("removing a player voids their token and others see removed: true", async () => {
    const t = await table(3, true);
    t.c[0]!.send({
      type: "host",
      action: { type: "removePlayer", playerId: t.ids[1]!.playerId },
    });
    expect(await t.c[1]!.closed()).toBe(4004);
    const v = await view(t.c[2]!, (x) => x.players.some((p) => p.removed));
    expect(v.players.find((p) => p.id === t.ids[1]!.playerId)?.removed).toBe(true);
    expect(v.game!.removedPlayerIds).toEqual([t.ids[1]!.playerId]);
    const again = await TestClient.connect(srv, t.ids[1]!);
    clients.push(again);
    expect(await again.closed()).toBe(4001);
  });
});

describe("end of the game and back to the lobby", () => {
  it("removing down to the last player finishes the game; backToLobby resets", async () => {
    const t = await table(2, true);
    t.c[0]!.send({ type: "backToLobby" });
    expect(await waitErrors(t.c[0]!, 1)).toEqual(["NOT_FINISHED"]);
    t.c[0]!.send({
      type: "host",
      action: { type: "removePlayer", playerId: t.ids[1]!.playerId },
    });
    const fin = await view(t.c[0]!, (x) => x.status === "finished");
    expect(fin.game!.winnerIds).toEqual([t.ids[0]!.playerId]);
    t.c[0]!.send({ type: "backToLobby" });
    const lobby = await view(t.c[0]!, (x) => x.status === "lobby" && x.gameNo === 2);
    expect(lobby).toMatchObject({ game: null, gameNo: 2, endReason: null });
    expect(lobby.version).toBeGreaterThan(fin.version);
    expect(lobby.players.map((p) => p.id)).toEqual([t.ids[0]!.playerId]);
    expect(srv.store.getPlayers(t.roomId)).toHaveLength(1);
  });
});
