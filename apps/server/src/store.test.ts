import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { Store } from "./store.js";

const stores: Store[] = [];
function mem(): Store {
  const s = new Store(":memory:");
  stores.push(s);
  return s;
}
const p = (id: string, name = id) => ({ id, name, tokenHash: `h-${id}` });

afterEach(() => {
  for (const s of stores.splice(0)) {
    try {
      s.close();
    } catch {
      // already closed
    }
  }
});

describe("rooms and players", () => {
  it("creates a lobby with the host on seat 0", () => {
    const s = mem();
    s.createRoom("R1", p("a", "Anna"), 10);
    const room = s.getRoom("R1");
    expect(room).toMatchObject({
      status: "lobby",
      settingsJson: "{}",
      gameNo: 1,
      stateJson: null,
      version: 0,
      lastActivityAt: 10,
    });
    expect(s.getPlayers("R1")).toMatchObject([{ id: "a", seat: 0, isHost: true, removed: false }]);
    expect(s.roomExists("R1")).toBe(true);
    expect(s.roomExists("nope")).toBe(false);
  });

  it("joins with rising seats and bumps the version", () => {
    const s = mem();
    s.createRoom("R1", p("a", "Anna"), 10);
    expect(s.addPlayer("R1", p("b", "Bo"), 11)).toEqual({ ok: true });
    expect(s.getPlayers("R1").map((x) => x.seat)).toEqual([0, 1]);
    expect(s.getRoom("R1")?.version).toBe(1);
  });

  it("rejects duplicate names case-insensitively", () => {
    const s = mem();
    s.createRoom("R1", p("a", "Anna"), 10);
    expect(s.addPlayer("R1", p("b", "ANNA"), 11)).toEqual({ ok: false, code: "NAME_TAKEN" });
  });

  it("stores NFC names and rejects canonically equivalent names", () => {
    const s = mem();
    s.createRoom("R1", p("a", "Jo\u0308rg"), 10);
    expect(s.getPlayers("R1")[0]?.name).toBe("Jörg");
    expect(s.addPlayer("R1", p("b", "Jörg"), 11)).toEqual({ ok: false, code: "NAME_TAKEN" });
    expect(s.addPlayer("R1", p("b2", "JÖRG"), 11)).toEqual({ ok: false, code: "NAME_TAKEN" });

    s.createRoom("R2", p("c", "Anna"), 10);
    expect(s.addPlayer("R2", p("d", "Jo\u0308rg"), 11)).toEqual({ ok: true });
    expect(s.getPlayers("R2")[1]?.name).toBe("Jörg");
  });

  it("rejects the 7th player, unknown rooms and running games", () => {
    const s = mem();
    s.createRoom("R1", p("p0"), 1);
    for (let i = 1; i < 6; i++) expect(s.addPlayer("R1", p(`p${i}`), 2).ok).toBe(true);
    expect(s.addPlayer("R1", p("x"), 3)).toEqual({ ok: false, code: "ROOM_FULL" });
    expect(s.addPlayer("zzz", p("x"), 3)).toEqual({ ok: false, code: "ROOM_NOT_FOUND" });
    s.saveGame("R1", "playing", { stateVersion: 1 }, 4);
    expect(s.addPlayer("R1", p("y"), 5)).toEqual({ ok: false, code: "ROOM_NOT_JOINABLE" });
  });

  it("reuses the lowest free seat after a lobby removal", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    s.addPlayer("R1", p("b"), 2);
    s.addPlayer("R1", p("c"), 3);
    expect(s.removeLobbyPlayer("R1", "b", 4)).toBe(true);
    s.addPlayer("R1", p("d"), 5);
    expect(s.getPlayers("R1").find((x) => x.id === "d")?.seat).toBe(1);
    expect(s.removeLobbyPlayer("R1", "ghost", 6)).toBe(false);
  });
});

describe("game state", () => {
  it("saveGame bumps the version and stores JSON", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    s.saveGame("R1", "playing", { stateVersion: 1, x: 2 }, 5);
    const room = s.getRoom("R1");
    expect(room?.status).toBe("playing");
    expect(room?.version).toBe(1);
    expect(JSON.parse(room?.stateJson ?? "null")).toEqual({ stateVersion: 1, x: 2 });
    expect(room?.lastActivityAt).toBe(5);
  });

  it("setSettings works only in the lobby", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    expect(s.setSettings("R1", { k: 1 }, 2)).toBe(true);
    expect(s.getRoom("R1")?.settingsJson).toBe('{"k":1}');
    expect(s.getRoom("R1")?.version).toBe(1);
    s.saveGame("R1", "playing", { stateVersion: 1 }, 3);
    expect(s.setSettings("R1", { k: 2 }, 4)).toBe(false);
    expect(s.getRoom("R1")?.settingsJson).toBe('{"k":1}');
  });

  it("endGame finishes the room and clears the state", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    s.saveGame("R1", "playing", { stateVersion: 9 }, 2);
    s.endGame("R1", 3);
    const room = s.getRoom("R1");
    expect(room).toMatchObject({
      status: "finished",
      stateJson: null,
      version: 2,
      lastActivityAt: 3,
    });
  });

  it("removeGamePlayer saves state and clears the token", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    s.addPlayer("R1", p("b"), 2);
    s.saveGame("R1", "playing", { stateVersion: 1 }, 3);
    s.removeGamePlayer("R1", "b", "playing", { stateVersion: 1, r: true }, 4);
    expect(s.getPlayers("R1")[1]).toMatchObject({ removed: true, tokenHash: "" });
    expect(s.getRoom("R1")?.version).toBe(3);
  });

  it("resetToLobby needs finished, bumps gameNo and deletes removed rows", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    s.addPlayer("R1", p("b"), 2);
    expect(s.resetToLobby("R1", 3)).toBe(false);
    s.saveGame("R1", "playing", { stateVersion: 1 }, 3);
    s.removeGamePlayer("R1", "b", "finished", { stateVersion: 1 }, 4);
    const before = s.getRoom("R1")?.version ?? 0;
    expect(s.resetToLobby("R1", 5)).toBe(true);
    const room = s.getRoom("R1");
    expect(room).toMatchObject({ status: "lobby", gameNo: 2, stateJson: null });
    expect(room?.version).toBe(before + 1);
    expect(s.getPlayers("R1").map((x) => x.id)).toEqual(["a"]);
  });
});

describe("cleanup and host", () => {
  it("deleteIdleRooms respects the keep list", () => {
    const s = mem();
    s.createRoom("old", p("a"), 10);
    s.createRoom("kept", p("b"), 10);
    s.createRoom("fresh", p("c"), 100);
    expect(s.deleteIdleRooms(50, ["kept"])).toBe(1);
    expect(s.roomExists("old")).toBe(false);
    expect(s.getPlayers("old")).toEqual([]);
    expect(s.roomExists("kept")).toBe(true);
    expect(s.roomExists("fresh")).toBe(true);
  });

  it("touchRoom changes activity but not the version", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    s.touchRoom("R1", 9);
    expect(s.getRoom("R1")).toMatchObject({ lastActivityAt: 9, version: 0 });
  });

  it("transferHost returns the right codes", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    s.addPlayer("R1", p("b"), 2);
    s.addPlayer("R1", p("c"), 3);
    expect(s.transferHost("R1", "b", "c", 4)).toBe("NOT_HOST");
    expect(s.transferHost("R1", "a", "ghost", 4)).toBe("UNKNOWN_PLAYER");
    expect(s.transferHost("R1", "a", "a", 4)).toBe("ALREADY_HOST");
    s.saveGame("R1", "playing", { stateVersion: 1 }, 5);
    s.removeGamePlayer("R1", "c", "playing", { stateVersion: 1 }, 6);
    expect(s.transferHost("R1", "a", "c", 7)).toBe("PLAYER_REMOVED");
    expect(s.transferHost("R1", "a", "b", 8)).toBe("OK");
    expect(s.getPlayers("R1").map((x) => x.isHost)).toEqual([false, true, false]);
  });
});

describe("file database", () => {
  it("reopens an existing file", () => {
    const dir = mkdtempSync(join(tmpdir(), "kapitalist-store-"));
    try {
      const file = join(dir, "sub", "k.db");
      const a = new Store(file);
      a.createRoom("R1", p("a", "Anna"), 1);
      a.close();
      const b = new Store(file);
      stores.push(b);
      expect(b.getRoom("R1")?.id).toBe("R1");
      expect(b.getPlayers("R1")).toHaveLength(1);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("throws on an unknown schema version", () => {
    const dir = mkdtempSync(join(tmpdir(), "kapitalist-store-"));
    try {
      const file = join(dir, "old.db");
      const raw = new DatabaseSync(file);
      raw.exec("PRAGMA user_version = 7");
      raw.close();
      expect(() => new Store(file)).toThrow("unsupported database schema; reset the database file");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("keeps WAL mode when reopening a file", () => {
    const dir = mkdtempSync(join(tmpdir(), "kapitalist-store-"));
    try {
      const file = join(dir, "wal.db");
      new Store(file).close();
      const b = new Store(file);
      stores.push(b);
      const raw = new DatabaseSync(file);
      try {
        const row = raw.prepare("PRAGMA journal_mode").get() as unknown as {
          journal_mode: string;
        };
        expect(row.journal_mode).toBe("wal");
      } finally {
        raw.close();
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("transactions", () => {
  it("rolls back a failing statement and keeps working", () => {
    const s = mem();
    s.createRoom("R1", p("a"), 1);
    const version = s.getRoom("R1")?.version;
    const players = s.getPlayers("R1");
    expect(() => s.createRoom("R2", p("a"), 2)).toThrow();
    expect(s.roomExists("R2")).toBe(false);
    expect(s.getRoom("R1")?.version).toBe(version);
    expect(s.getPlayers("R1")).toEqual(players);
    s.createRoom("R3", p("z"), 3);
    expect(s.roomExists("R3")).toBe(true);
  });
});
