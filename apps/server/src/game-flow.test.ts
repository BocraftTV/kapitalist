import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyAction,
  createGame,
  createSeededRng,
  getBoard,
  DEFAULT_BOARD_ID,
} from "@kapitalist/engine";
import type { GameState } from "@kapitalist/engine";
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

const SEED = 4242;
let dir: string;
let srv: TestServer;
const clients: TestClient[] = [];

beforeEach(async () => {
  dir = makeTmpDir();
  srv = await startServer(`${dir}/db.sqlite`, { rng: createSeededRng(SEED) });
});
afterEach(async () => {
  clients.splice(0).forEach((c) => c.close());
  await srv.close();
  removeDir(dir);
});

describe("full game over WebSocket", () => {
  it("3 players, 3 rounds: positions and turns match the engine replay with the same seed", async () => {
    const ids: Identity[] = [await createRoom(srv, "Host")];
    ids.push(await joinRoom(srv, ids[0]!.roomId, "Gast1"));
    ids.push(await joinRoom(srv, ids[0]!.roomId, "Gast2"));
    const cs: TestClient[] = [];
    for (const id of ids) {
      const c = await TestClient.connect(srv, id);
      clients.push(c);
      await c.latestView();
      cs.push(c);
    }

    // Replay: the server rng is used by start and by every roll, in that order
    const rng = createSeededRng(SEED);
    const created = createGame({
      board: getBoard(DEFAULT_BOARD_ID)!,
      rules: {},
      playerIds: ids.map((i) => i.playerId),
      rng,
    });
    if (!created.ok) throw new Error("replay setup failed");
    let expected: GameState = created.state;

    cs[0]!.send({ type: "start" });
    for (const c of cs) await c.latestView((v) => v.status === "playing");

    for (let step = 0; step < 3 * 3 * 2; step++) {
      const idx = ids.findIndex((i) => i.playerId === expected.activePlayerId);
      const action = expected.turnPhase === "roll" ? "rollDice" : "endTurn";
      const next = applyAction(expected, expected.activePlayerId, { type: action }, rng);
      if (!next.ok) throw new Error(`replay rejected: ${next.code}`);
      expected = next.state;
      const seen = cs.map((c) => c.nextView((v) => v.game !== null && v.version > 0 && matches(v)));
      function matches(v: { game: { turn: number; turnPhase: string } | null }) {
        return v.game!.turn === expected.turn && v.game!.turnPhase === expected.turnPhase;
      }
      cs[idx]!.send({ type: "action", action: { type: action } });
      const views = await Promise.all(seen);
      for (const v of views) {
        expect(v.game).toMatchObject({
          activePlayerId: expected.activePlayerId,
          turn: expected.turn,
          turnPhase: expected.turnPhase,
          positions: expected.positions,
        });
        expect(v.game!.lastRoll?.seq).toBe(expected.rollSeq);
      }
    }
    expect(expected.turn).toBe(10);
    expect(srv.store.getRoom(ids[0]!.roomId)!.status).toBe("playing");
  });
});
