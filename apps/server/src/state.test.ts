import { afterEach, describe, expect, it } from "vitest";
import { STATE_VERSION } from "@kapitalist/engine";
import { loadState } from "./state.js";
import { Store } from "./store.js";

const stores: Store[] = [];
afterEach(() => {
  for (const s of stores.splice(0)) s.close();
});

function room(): Store {
  const s = new Store(":memory:");
  stores.push(s);
  s.createRoom("ROOM01", { id: "a", name: "Anna", tokenHash: "ha" }, 10);
  return s;
}
function logger() {
  const calls: { obj: Record<string, unknown>; msg: string }[] = [];
  return {
    calls,
    log: { warn: (obj: Record<string, unknown>, msg: string) => void calls.push({ obj, msg }) },
  };
}
const row = (s: Store) => s.getRoom("ROOM01")!;

describe("loadState", () => {
  it("returns null without a stored state and does not end the room", () => {
    const s = room();
    expect(loadState(s, row(s), 20)).toEqual({ state: null, ended: false });
    expect(row(s).status).toBe("lobby");
  });

  it("loads a state with the supported version", () => {
    const s = room();
    s.saveGame("ROOM01", "playing", { stateVersion: STATE_VERSION, turn: 3 }, 20);
    const r = loadState(s, row(s), 30);
    expect(r.ended).toBe(false);
    expect(r.state).toMatchObject({ turn: 3 });
    expect(row(s).status).toBe("playing");
  });

  it.each([
    ["version 999", JSON.stringify({ stateVersion: 999, secretStuff: "TOPSECRET" })],
    ["garbage JSON", "{not json TOPSECRET"],
  ])("ends the room on %s, logs codes only, and a second load is quiet", (_n, json) => {
    const s = room();
    s.saveGame("ROOM01", "playing", { stateVersion: STATE_VERSION }, 20);
    // write the raw text directly: saveGame always stringifies
    (s as unknown as { db: { prepare(q: string): { run(...a: unknown[]): void } } }).db
      .prepare("UPDATE rooms SET state_json = ? WHERE id = ?")
      .run(json, "ROOM01");
    const before = row(s).version;
    const { calls, log } = logger();
    expect(loadState(s, row(s), 40, log)).toEqual({ state: null, ended: true });
    const after = row(s);
    expect(after.status).toBe("finished");
    expect(after.stateJson).toBeNull();
    expect(after.version).toBe(before + 1);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.msg).toBe("stored game state rejected");
    expect(Object.keys(calls[0]!.obj).sort()).toEqual(["code", "found", "supported"]);
    expect(JSON.stringify(calls)).not.toContain("TOPSECRET");
    expect(loadState(s, after, 50, log)).toEqual({ state: null, ended: false });
    expect(calls).toHaveLength(1);
  });
});
