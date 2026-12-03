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

/** Three connected players in a started room; the crafted state is written with `craft`. */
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

function activeIndex(ids: Identity[], state: any): number {
  return ids.findIndex((i) => i.playerId === state.activePlayerId);
}

describe("buildings, mortgages and debts over WebSocket", () => {
  it("build on a whole group reaches every client with money and log", async () => {
    const { ids, cs, craft } = await startedRoom();
    const state = craft((s) => {
      s.turnPhase = "roll";
      s.debts = [];
      s.resume = null;
      for (const id of altstadt) s.owners[id] = s.activePlayerId;
      s.money[s.activePlayerId] = 1000;
    });
    const a = activeIndex(ids, state);
    const views = await act(cs, cs[a]!, { type: "build", squareId: altstadt[0] });
    for (const v of views) {
      expect(v.game!.buildings[altstadt[0]!]).toBe(1);
      expect(v.game!.money[state.activePlayerId]).toBe(1000 - 50);
      expect(v.game!.log.some((l) => l.event.type === "buildingBought")).toBe(true);
    }
  });

  it("GROUP_INCOMPLETE goes only to the sender with its reqId", async () => {
    const { ids, cs, craft } = await startedRoom();
    const state = craft((s) => {
      s.turnPhase = "roll";
      s.debts = [];
      s.owners[altstadt[0]!] = s.activePlayerId;
      s.money[s.activePlayerId] = 1000;
    });
    const a = activeIndex(ids, state);
    const others = cs.filter((_, i) => i !== a);
    const counts = others.map((c) => c.messages.length);
    const err = await nextError(cs[a]!, () =>
      cs[a]!.send({
        type: "action",
        reqId: "r1",
        action: { type: "build", squareId: altstadt[0] },
      }),
    );
    expect(err).toMatchObject({ code: "GROUP_INCOMPLETE", reqId: "r1" });
    await new Promise((r) => setTimeout(r, 150));
    others.forEach((c, i) => expect(c.messages.length).toBe(counts[i]));
  });

  it("mortgage and redeem change the money by the terms", async () => {
    const { ids, cs, craft } = await startedRoom();
    const state = craft((s) => {
      s.turnPhase = "roll";
      s.debts = [];
      s.owners[altstadt[0]!] = s.activePlayerId;
      s.money[s.activePlayerId] = 1000;
    });
    const a = activeIndex(ids, state);
    const me = state.activePlayerId as string;
    const value = (board.squares.find((q) => q.id === altstadt[0]) as { price: number }).price / 2;
    const terms = { mortgage: value, redeem: value + Math.ceil(value / 10) };
    const [m] = await act(cs, cs[a]!, { type: "mortgage", squareId: altstadt[0] });
    expect(m!.game!.money[me]).toBe(1000 + terms.mortgage);
    expect(m!.game!.mortgaged).toContain(altstadt[0]);
    const [r] = await act(cs, cs[a]!, { type: "redeem", squareId: altstadt[0] });
    expect(r!.game!.money[me]).toBe(1000 + terms.mortgage - terms.redeem);
    expect(r!.game!.mortgaged).not.toContain(altstadt[0]);
  });

  it("a debtor who is not on turn acts; the active player gets NOT_YOUR_TURN; payDebt pays", async () => {
    const { ids, cs, craft } = await startedRoom();
    const state = craft((s) => {
      const active = s.activePlayerId as string;
      const debtor = s.playerOrder.find((p: string) => p !== active);
      s.turnPhase = "debt";
      s.resume = { type: "phase", phase: "end" };
      s.debts = [
        { debtorId: debtor, creditors: [{ playerId: active, amount: 70 }], reason: "rent" },
      ];
      s.money[active] = 500;
      s.money[debtor] = 300;
    });
    const a = activeIndex(ids, state);
    const d = ids.findIndex((i) => i.playerId === state.debts[0].debtorId);
    const err = await nextError(cs[a]!, () =>
      cs[a]!.send({ type: "action", reqId: "x", action: { type: "payDebt" } }),
    );
    expect(err.code).toBe("NOT_YOUR_TURN");
    const views = await act(cs, cs[d]!, { type: "payDebt" });
    for (const v of views) {
      expect(v.game!.money[state.activePlayerId]).toBe(570);
      expect(v.game!.money[state.debts[0].debtorId]).toBe(230);
      expect(v.game!.debts).toEqual([]);
      expect(v.game!.turnPhase).toBe("end");
    }
  });

  it("declareBankruptcy to a player sells buildings and pays the creditor", async () => {
    const { ids, cs, craft } = await startedRoom();
    const state = craft((s) => {
      const active = s.activePlayerId as string;
      const debtor = s.playerOrder.find((p: string) => p !== active);
      for (const id of hafen) s.owners[id] = debtor;
      s.buildings[hafen[0]!] = 1;
      s.owners[altstadt[0]!] = debtor;
      s.mortgaged = [altstadt[0]!];
      s.turnPhase = "debt";
      s.resume = { type: "phase", phase: "end" };
      s.debts = [
        { debtorId: debtor, creditors: [{ playerId: active, amount: 5000 }], reason: "rent" },
      ];
      s.money[active] = 500;
      s.money[debtor] = 100;
    });
    const active = state.activePlayerId as string;
    const d = ids.findIndex((i) => i.playerId === state.debts[0].debtorId);
    const debtor = ids[d]!.playerId;
    const views = await act(cs, cs[d]!, { type: "declareBankruptcy" });
    for (const v of views) {
      const g = v.game!;
      expect(g.bankruptPlayerIds).toContain(debtor);
      expect(g.buildings[hafen[0]!]).toBeUndefined();
      expect(g.money[active]).toBeGreaterThan(600);
      expect(g.owners[hafen[0]!]).toBe(active);
      expect(g.mortgaged).toContain(altstadt[0]);
      expect(g.log.some((l) => l.event.type === "bankrupt")).toBe(true);
    }
  });

  it("a bankruptcy to a player without cash leaves interestDue in the view", async () => {
    const { ids, cs, craft } = await startedRoom();
    const state = craft((s) => {
      const active = s.activePlayerId as string;
      const debtor = s.playerOrder.find((p: string) => p !== active);
      s.owners[altstadt[0]!] = debtor;
      s.mortgaged = [altstadt[0]!];
      s.turnPhase = "debt";
      s.resume = { type: "phase", phase: "end" };
      s.debts = [
        { debtorId: debtor, creditors: [{ playerId: active, amount: 5000 }], reason: "rent" },
      ];
      s.money[active] = 0;
      s.money[debtor] = 0;
    });
    const d = ids.findIndex((i) => i.playerId === state.debts[0].debtorId);
    const views = await act(cs, cs[d]!, { type: "declareBankruptcy" });
    for (const v of views) {
      expect(v.game!.owners[altstadt[0]!]).toBe(state.activePlayerId);
      expect(v.game!.interestDue).toContain(altstadt[0]);
    }
  });

  it("no raw snapshot contains secret fields", async () => {
    const { cs, craft } = await startedRoom();
    craft((s) => {
      s.turnPhase = "roll";
    });
    for (const c of cs) {
      await c.latestView();
      for (const raw of c.raw) {
        expect(raw).not.toContain('"secret"');
        expect(raw).not.toContain("stateVersion");
        expect(raw).not.toContain('"decks"');
        expect(raw).not.toContain('"discards"');
      }
    }
  });
});
