import { afterEach, describe, expect, it, vi } from "vitest";
import { IDLE_MS, SWEEP_INTERVAL_MS, startSweeper, sweepIdleRooms } from "./sweeper.js";
import { Store } from "./store.js";

const H = 60 * 60 * 1000;
const stores: Store[] = [];
let clock = 1_000_000;
let connected: string[] = [];

function mem(): Store {
  const s = new Store(":memory:");
  stores.push(s);
  return s;
}
const sweep = (store: Store, maxIdleMs = IDLE_MS) =>
  sweepIdleRooms({
    store,
    hub: { connectedRoomIds: () => connected },
    now: () => clock,
    maxIdleMs,
  });

afterEach(() => {
  vi.useRealTimers();
  for (const s of stores.splice(0)) s.close();
  clock = 1_000_000;
  connected = [];
});

/** A room of each kind, written through the store at the current clock. */
function threeRooms(store: Store): string[] {
  const make = (id: string): void => {
    store.createRoom(id, { id: `${id}-h`, name: "H", tokenHash: `h-${id}` }, clock);
    store.addPlayer(id, { id: `${id}-g`, name: "G", tokenHash: `g-${id}` }, clock);
  };
  make("LOBBY2");
  make("PLAYNG");
  make("FINISH");
  store.saveGame("PLAYNG", "playing", { stateVersion: 1 }, clock);
  store.saveGame("FINISH", "finished", { stateVersion: 1, winnerIds: ["p0"] }, clock);
  return ["LOBBY2", "PLAYNG", "FINISH"];
}

describe("sweepIdleRooms with a steerable clock", () => {
  it("keeps rooms idle for 47 hours and deletes those idle for 49 hours: lobby, running and finished alike", () => {
    const store = mem();
    const rooms = threeRooms(store);
    clock += 47 * H;
    expect(sweep(store)).toBe(0);
    for (const id of rooms) expect(store.getRoom(id)).toBeDefined();
    clock += 2 * H;
    expect(sweep(store)).toBe(3);
    for (const id of rooms) {
      expect(store.getRoom(id)).toBeUndefined();
      expect(store.getPlayers(id)).toEqual([]);
    }
    expect(sweep(store)).toBe(0);
  });

  it("the boundary: exactly 48 hours is not yet more than 48 hours", () => {
    const store = mem();
    threeRooms(store);
    clock += 48 * H;
    expect(sweep(store)).toBe(0);
    clock += 1;
    expect(sweep(store)).toBe(3);
  });

  it("a room with a connection is never idle; activity restarts the clock", () => {
    const store = mem();
    store.createRoom("HOSTRM", { id: "a", name: "Anna", tokenHash: "ha" }, clock);
    store.createRoom("OTHERR", { id: "b", name: "Bert", tokenHash: "hb" }, clock);
    connected = ["HOSTRM"];
    clock += 49 * H;
    expect(sweep(store)).toBe(1);
    expect(store.getRoom("OTHERR")).toBeUndefined();
    clock += 100 * H;
    expect(sweep(store)).toBe(0);
    // the connection ends and the room is touched: the idle clock starts from there
    connected = [];
    store.touchRoom("HOSTRM", clock);
    const endedAt = clock;
    clock = endedAt + 47 * H;
    expect(sweep(store)).toBe(0);
    clock = endedAt + 49 * H;
    expect(sweep(store)).toBe(1);
    expect(store.getRoom("HOSTRM")).toBeUndefined();
  });
});

describe("startSweeper", () => {
  it("reports only safe error metadata and continues after failed sweeps", () => {
    vi.useFakeTimers();
    let calls = 0;
    const errors: { name: string; code?: string }[] = [];
    const store = {
      deleteIdleRooms: () => {
        calls++;
        if (calls < 3) throw Object.assign(new Error("database details"), { code: "SQLITE_FULL" });
        return 0;
      },
    };
    const s = startSweeper({
      store: store as unknown as Store,
      hub: { connectedRoomIds: () => [] },
      now: () => 10 * H,
      maxIdleMs: 2 * H,
      intervalMs: SWEEP_INTERVAL_MS,
      onSweepError: (error) => errors.push(error),
    });

    expect(calls).toBe(1);
    expect(errors).toEqual([{ name: "Error", code: "SQLITE_FULL" }]);
    vi.advanceTimersByTime(SWEEP_INTERVAL_MS);
    expect(calls).toBe(2);
    expect(errors).toHaveLength(2);
    vi.advanceTimersByTime(SWEEP_INTERVAL_MS);
    expect(calls).toBe(3);
    expect(errors).toHaveLength(2);
    s.stop();
  });

  it("runs once at the start and then every interval; stop ends it", () => {
    vi.useFakeTimers();
    const calls: number[] = [];
    const store = {
      deleteIdleRooms: (cutoff: number) => (calls.push(cutoff), calls.length === 2 ? 2 : 0),
    };
    const swept: number[] = [];
    const s = startSweeper({
      store: store as unknown as Store,
      hub: { connectedRoomIds: () => [] },
      now: () => 10 * H,
      maxIdleMs: 2 * H,
      intervalMs: SWEEP_INTERVAL_MS,
      onSwept: (n) => swept.push(n),
    });
    expect(calls).toEqual([8 * H]);
    vi.advanceTimersByTime(SWEEP_INTERVAL_MS - 1);
    expect(calls).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(calls).toHaveLength(2);
    expect(swept).toEqual([2]); // only a non-zero count is reported
    vi.advanceTimersByTime(3 * SWEEP_INTERVAL_MS);
    expect(calls).toHaveLength(5);
    s.stop();
    vi.advanceTimersByTime(10 * SWEEP_INTERVAL_MS);
    expect(calls).toHaveLength(5);
  });

  it("the defaults are 48 hours and one hour", () => {
    expect(IDLE_MS).toBe(48 * H);
    expect(SWEEP_INTERVAL_MS).toBe(H);
  });
});
