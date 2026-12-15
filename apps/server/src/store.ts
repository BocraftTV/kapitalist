import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { MAX_PLAYERS } from "@kapitalist/shared";
import type { RoomStatus } from "@kapitalist/shared";

export interface RoomRow {
  id: string;
  status: RoomStatus;
  /** Lobby choices as JSON text; a running game uses the values in its state. */
  settingsJson: string;
  /** Number of the game in this room, from 1; rises with every "back to the lobby". */
  gameNo: number;
  stateJson: string | null;
  version: number;
  createdAt: number;
  updatedAt: number;
  /** Last activity for the cleanup (rules.md §14); never leaves the server. */
  lastActivityAt: number;
}

export interface PlayerRow {
  id: string;
  roomId: string;
  name: string;
  tokenHash: string;
  seat: number;
  isHost: boolean;
  /** Marked as removed by the host (running game only; the token hash is then empty). */
  removed: boolean;
}

export type AddPlayerResult =
  | { ok: true }
  | { ok: false; code: "ROOM_NOT_FOUND" | "ROOM_NOT_JOINABLE" | "ROOM_FULL" | "NAME_TAKEN" };

const normalizeName = (name: string) => name.normalize("NFC");

const SCHEMA = `
CREATE TABLE IF NOT EXISTS rooms (
  id TEXT PRIMARY KEY,
  status TEXT NOT NULL CHECK (status IN ('lobby','playing','finished')),
  state_json TEXT,
  settings_json TEXT NOT NULL DEFAULT '{}',
  version INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  game_no INTEGER NOT NULL DEFAULT 1,
  last_activity_at INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY,
  room_id TEXT NOT NULL REFERENCES rooms(id),
  name TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  seat INTEGER NOT NULL,
  is_host INTEGER NOT NULL DEFAULT 0,
  removed INTEGER NOT NULL DEFAULT 0,
  UNIQUE (room_id, seat)
);
CREATE UNIQUE INDEX IF NOT EXISTS players_room_name ON players (room_id, lower(name));
`;

const SCHEMA_VERSION = 1;

function roomFromRow(r: Record<string, unknown>): RoomRow {
  return {
    id: r["id"] as string,
    status: r["status"] as RoomStatus,
    settingsJson: r["settings_json"] as string,
    gameNo: r["game_no"] as number,
    stateJson: r["state_json"] as string | null,
    version: r["version"] as number,
    createdAt: r["created_at"] as number,
    updatedAt: r["updated_at"] as number,
    lastActivityAt: r["last_activity_at"] as number,
  };
}

function playerFromRow(r: Record<string, unknown>): PlayerRow {
  return {
    id: r["id"] as string,
    roomId: r["room_id"] as string,
    name: r["name"] as string,
    tokenHash: r["token_hash"] as string,
    seat: r["seat"] as number,
    isHost: r["is_host"] === 1,
    removed: r["removed"] === 1,
  };
}

export class Store {
  private readonly db: DatabaseSync;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA journal_mode = WAL");
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec("PRAGMA busy_timeout = 5000");
    const row = this.db.prepare("PRAGMA user_version").get() as unknown as {
      user_version: number | bigint;
    };
    const userVersion = Number(row.user_version);
    if (userVersion === 0) {
      this.tx(() => {
        this.db.exec(SCHEMA);
        this.db.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
      });
    } else if (userVersion !== SCHEMA_VERSION) {
      this.db.close();
      throw new Error("unsupported database schema; reset the database file");
    }
  }

  /** Runs `fn` in one transaction; inside an open transaction it joins the outer one. */
  private tx<T>(fn: () => T): T {
    if (this.db.isTransaction) return fn();
    this.db.exec("BEGIN");
    try {
      const result = fn();
      this.db.exec("COMMIT");
      return result;
    } catch (err) {
      try {
        this.db.exec("ROLLBACK");
      } catch {
        // rollback failed; report the original error
      }
      throw err;
    }
  }

  close(): void {
    this.db.close();
  }

  roomExists(id: string): boolean {
    return this.db.prepare("SELECT 1 FROM rooms WHERE id = ?").get(id) !== undefined;
  }

  getRoom(id: string): RoomRow | undefined {
    const r = this.db.prepare("SELECT * FROM rooms WHERE id = ?").get(id) as unknown as
      Record<string, unknown> | undefined;
    return r ? roomFromRow(r) : undefined;
  }

  getPlayers(roomId: string): PlayerRow[] {
    const rows = this.db
      .prepare("SELECT * FROM players WHERE room_id = ? ORDER BY seat")
      .all(roomId) as unknown as Record<string, unknown>[];
    return rows.map(playerFromRow);
  }

  /** A change of the room or its players: the version counts up, and it counts as activity. */
  private bumpVersion(roomId: string, now: number): void {
    this.db
      .prepare(
        "UPDATE rooms SET version = version + 1, updated_at = ?, last_activity_at = ? WHERE id = ?",
      )
      .run(now, now, roomId);
  }

  createRoom(
    roomId: string,
    host: Omit<PlayerRow, "roomId" | "seat" | "isHost" | "removed">,
    now: number,
  ): void {
    this.tx(() => {
      this.db
        .prepare(
          "INSERT INTO rooms (id, status, state_json, version, created_at, updated_at, last_activity_at) VALUES (?, 'lobby', NULL, 0, ?, ?, ?)",
        )
        .run(roomId, now, now, now);
      this.db
        .prepare(
          "INSERT INTO players (id, room_id, name, token_hash, seat, is_host) VALUES (?, ?, ?, ?, 0, 1)",
        )
        .run(host.id, roomId, normalizeName(host.name), host.tokenHash);
    });
  }

  /** Adds a non-host player to a lobby and bumps the room version, atomically. */
  addPlayer(
    roomId: string,
    player: Omit<PlayerRow, "roomId" | "seat" | "isHost" | "removed">,
    now: number,
  ): AddPlayerResult {
    return this.tx((): AddPlayerResult => {
      const room = this.getRoom(roomId);
      if (!room) return { ok: false, code: "ROOM_NOT_FOUND" };
      if (room.status !== "lobby") return { ok: false, code: "ROOM_NOT_JOINABLE" };
      const players = this.getPlayers(roomId);
      if (players.length >= MAX_PLAYERS) return { ok: false, code: "ROOM_FULL" };
      const name = normalizeName(player.name);
      const key = name.toLowerCase();
      if (players.some((p) => normalizeName(p.name).toLowerCase() === key))
        return { ok: false, code: "NAME_TAKEN" };
      // The lowest free seat: a seat freed by removing a lobby player is used again
      let seat = 0;
      while (players.some((p) => p.seat === seat)) seat++;
      this.db
        .prepare(
          "INSERT INTO players (id, room_id, name, token_hash, seat, is_host) VALUES (?, ?, ?, ?, ?, 0)",
        )
        .run(player.id, roomId, name, player.tokenHash, seat);
      this.bumpVersion(roomId, now);
      return { ok: true };
    });
  }

  /** Persists the game state and bumps the version; also counts as activity. */
  saveGame(roomId: string, status: RoomStatus, state: object, now: number): void {
    this.db
      .prepare(
        "UPDATE rooms SET status = ?, state_json = ?, version = version + 1, updated_at = ?, last_activity_at = ? WHERE id = ?",
      )
      .run(status, JSON.stringify(state), now, now, roomId);
  }

  /**
   * Cleanup (rules.md §14): deletes the rooms whose `last_activity_at` is before `cutoff`, except `keepRoomIds`,
   * players first and then the room, in one transaction. Returns the number of deleted rooms.
   */
  deleteIdleRooms(cutoff: number, keepRoomIds: string[]): number {
    return this.tx((): number => {
      const keep = new Set(keepRoomIds);
      const ids = (
        this.db
          .prepare("SELECT id FROM rooms WHERE last_activity_at < ?")
          .all(cutoff) as unknown as {
          id: string;
        }[]
      )
        .map((r) => r.id)
        .filter((id) => !keep.has(id));
      for (const id of ids) {
        this.db.prepare("DELETE FROM players WHERE room_id = ?").run(id);
        this.db.prepare("DELETE FROM rooms WHERE id = ?").run(id);
      }
      return ids.length;
    });
  }

  /**
   * Host handover (rules.md §11): `is_host` moves from `fromId` to `toId` in ONE transaction, so there is always exactly
   * one host. Returns an error code instead if the target is unknown, removed or already the host, or if `fromId` is
   * not the host any more; nothing is written then.
   */
  transferHost(
    roomId: string,
    fromId: string,
    toId: string,
    now: number,
  ): "OK" | "NOT_HOST" | "UNKNOWN_PLAYER" | "PLAYER_REMOVED" | "ALREADY_HOST" {
    return this.tx((): "OK" | "NOT_HOST" | "UNKNOWN_PLAYER" | "PLAYER_REMOVED" | "ALREADY_HOST" => {
      const players = this.getPlayers(roomId);
      if (!players.find((p) => p.id === fromId)?.isHost) return "NOT_HOST";
      const target = players.find((p) => p.id === toId);
      if (!target) return "UNKNOWN_PLAYER";
      if (target.removed) return "PLAYER_REMOVED";
      if (target.isHost) return "ALREADY_HOST";
      this.db
        .prepare("UPDATE players SET is_host = 0 WHERE id = ? AND room_id = ?")
        .run(fromId, roomId);
      this.db
        .prepare("UPDATE players SET is_host = 1 WHERE id = ? AND room_id = ?")
        .run(toId, roomId);
      this.bumpVersion(roomId, now);
      return "OK";
    });
  }

  /** Records activity (a connection opened or ended) without touching the version. */
  touchRoom(roomId: string, now: number): void {
    this.db.prepare("UPDATE rooms SET last_activity_at = ? WHERE id = ?").run(now, roomId);
  }

  /** Lobby only: replaces the stored lobby settings. Returns false unless the room is in the lobby. */
  setSettings(roomId: string, settings: object, now: number): boolean {
    return this.tx((): boolean => {
      if (this.getRoom(roomId)?.status !== "lobby") return false;
      this.db
        .prepare("UPDATE rooms SET settings_json = ? WHERE id = ?")
        .run(JSON.stringify(settings), roomId);
      this.bumpVersion(roomId, now);
      return true;
    });
  }

  /** Ends a game whose stored state cannot be used: status `finished`, state deleted, version bumped. */
  endGame(roomId: string, now: number): void {
    this.db
      .prepare(
        "UPDATE rooms SET status = 'finished', state_json = NULL, version = version + 1, updated_at = ?, last_activity_at = ? WHERE id = ?",
      )
      .run(now, now, roomId);
  }

  /** Lobby only: deletes the player's row (seat and name become free) and bumps the version. */
  removeLobbyPlayer(roomId: string, playerId: string, now: number): boolean {
    return this.tx((): boolean => {
      if (this.getRoom(roomId)?.status !== "lobby") return false;
      const gone = this.db
        .prepare("DELETE FROM players WHERE id = ? AND room_id = ?")
        .run(playerId, roomId);
      if (Number(gone.changes) === 0) return false;
      this.bumpVersion(roomId, now);
      return true;
    });
  }

  /**
   * Running game: saves the state after `removePlayer` and marks the row as removed with an empty token hash, in
   * ONE transaction, so state and row never disagree (rules.md §11).
   */
  removeGamePlayer(
    roomId: string,
    playerId: string,
    status: RoomStatus,
    state: object,
    now: number,
  ): void {
    this.tx(() => {
      this.saveGame(roomId, status, state, now);
      this.db
        .prepare("UPDATE players SET removed = 1, token_hash = '' WHERE id = ? AND room_id = ?")
        .run(playerId, roomId);
    });
  }

  /**
   * After the end of a game: removed players lose their row, the game state is deleted, the room is a lobby again
   * with the next game number. The version keeps counting (clients only accept a version that is not lower).
   * Returns false unless the room is `finished`.
   */
  resetToLobby(roomId: string, now: number): boolean {
    return this.tx((): boolean => {
      if (this.getRoom(roomId)?.status !== "finished") return false;
      this.db.prepare("DELETE FROM players WHERE room_id = ? AND removed = 1").run(roomId);
      this.db
        .prepare(
          "UPDATE rooms SET state_json = NULL, status = 'lobby', game_no = game_no + 1, version = version + 1, updated_at = ?, last_activity_at = ? WHERE id = ?",
        )
        .run(now, now, roomId);
      return true;
    });
  }
}
