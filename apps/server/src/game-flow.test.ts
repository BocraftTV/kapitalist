import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  applyAction,
  createGame,
  createSeededRng,
  getBoard,
  DEFAULT_BOARD_ID,
  viewFor,
} from "@kapitalist/engine";
import type { Action, GameState } from "@kapitalist/engine";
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
  it("3 players, 24 steps: state matches the engine replay with the same seed", async () => {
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
    const started = await Promise.all(cs.map((c) => c.latestView((v) => v.status === "playing")));
    const startVersion = started[0]!.version;

    // Never pays the jail fee: the replay and the server drive the game the same way.
    const choose = (state: GameState): { actor: string; action: Action } => {
      const active = state.activePlayerId;
      if (state.turnPhase === "auction") {
        const bidder = state.auction!.bidderId;
        return { actor: bidder, action: { type: "passAuction" } };
      }
      if (state.turnPhase === "debt") {
        for (const id of ids.map((i) => i.playerId)) {
          const d = viewFor(state, id).allowed;
          if (d.payDebt) return { actor: id, action: { type: "payDebt" } };
          if (d.declareBankruptcy) return { actor: id, action: { type: "declareBankruptcy" } };
        }
        throw new Error("replay: nobody can act in the debt phase");
      }
      const a = viewFor(state, active).allowed;
      if (a.buyProperty) return { actor: active, action: { type: "buyProperty" } };
      if (state.turnPhase === "buy") return { actor: active, action: { type: "declineProperty" } };
      if (a.rollDice) return { actor: active, action: { type: "rollDice" } };
      return { actor: active, action: { type: "endTurn" } };
    };

    for (let step = 0; step < 24; step++) {
      const { actor, action } = choose(expected);
      const idx = ids.findIndex((i) => i.playerId === actor);
      const next = applyAction(expected, actor, action, rng);
      if (!next.ok) throw new Error(`replay rejected: ${next.code}`);
      expected = next.state;
      const wanted = startVersion + step + 1;
      const seen = cs.map((c) => c.nextView((v) => v.version === wanted));
      cs[idx]!.send({ type: "action", action });
      const views = await Promise.all(seen);
      for (const v of views) {
        expect(v.game).toMatchObject({
          activePlayerId: expected.activePlayerId,
          turn: expected.turn,
          turnPhase: expected.turnPhase,
          positions: expected.positions,
          money: expected.money,
          owners: expected.owners,
          jail: expected.jail,
          bankruptPlayerIds: expected.bankruptPlayerIds,
        });
        expect(v.game!.lastRoll?.seq).toBe(expected.rollSeq);
      }
    }
    expect(expected.turn).toBeGreaterThanOrEqual(4);
    expect(srv.store.getRoom(ids[0]!.roomId)!.status).toBe("playing");
  });
});
