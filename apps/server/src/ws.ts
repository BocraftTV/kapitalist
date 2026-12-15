import type { FastifyInstance } from "fastify";
import websocket from "@fastify/websocket";
import type { Action, GameState, Rng } from "@kapitalist/engine";
import {
  MAX_PLAYERS,
  MIN_PLAYERS,
  WS_CLOSE_HELLO_FAILED,
  WS_CLOSE_HELLO_RETRY,
  WS_CLOSE_RATE_LIMITED,
  WS_CLOSE_REMOVED,
  clientMessageSchema,
  normalizeRoomId,
} from "@kapitalist/shared";
import type {
  ClientMessage,
  HostActionMessage,
  LobbySettings,
  WsErrorCode,
} from "@kapitalist/shared";
import type { WebSocket } from "ws";
import { hashToken } from "./crypto.js";
import { secretsEqual } from "./crypto.js";
import type { GameHook } from "./game.js";
import { Hub, send } from "./hub.js";
import type { Conn } from "./hub.js";
import { clientIp } from "./ip.js";
import { TokenBucketLimiter } from "./rate-limit.js";
import type { FailureLimiter } from "./rate-limit.js";
import { loadState } from "./state.js";
import type { StateLog } from "./state.js";
import type { PlayerRow, RoomRow, Store } from "./store.js";

/** The `settings` message: only the given fields change. */
type SettingsPatch = { [K in keyof LobbySettings]?: LobbySettings[K] | undefined };

export interface WsDeps {
  store: Store;
  hub: Hub;
  game: GameHook;
  rng: Rng;
  now: () => number;
  joinLimiter: FailureLimiter;
  trustProxyHeader: string | undefined;
  helloTimeoutMs: number;
  heartbeatIntervalMs: number;
}

const MAX_MISSED_PONGS = 2;
const MESSAGE_RATE_CAPACITY = 20;
const MESSAGE_RATE_PER_SECOND = 20;

/** What every handler needs; `log` is the app logger (codes and version numbers only). */
interface WsContext {
  store: Store;
  hub: Hub;
  game: GameHook;
  rng: Rng;
  now: () => number;
  log: StateLog;
}

const fail = (socket: WebSocket, code: WsErrorCode, reqId?: string) =>
  send(socket, reqId === undefined ? { type: "error", code } : { type: "error", code, reqId });

/** Authenticates a hello message. Returns the player id or undefined. */
function authenticate(store: Store, roomId: string, token: string): string | undefined {
  const players = store.getPlayers(normalizeRoomId(roomId));
  const hash = hashToken(token);
  let found: string | undefined;
  // A removed player cannot authenticate: skipped here, and their stored hash is empty anyway
  for (const p of players) if (!p.removed && secretsEqual(p.tokenHash, hash)) found = p.id;
  return found;
}

/** Records activity for the cleanup; never lets a closing database break a socket handler. */
function touch(ctx: WsContext, roomId: string): void {
  if (ctx.hub.isClosed()) return;
  try {
    ctx.store.touchRoom(roomId, ctx.now());
  } catch {
    // the room or the database is gone: nothing to record
  }
}

/**
 * Host check for every host message: the row of the sender (the authenticated connection, never a value from the
 * message) is read fresh from the store. Answers the error itself and returns undefined.
 */
function hostContext(ctx: WsContext, conn: Conn, reqId?: string) {
  const room = ctx.store.getRoom(conn.roomId);
  const players = ctx.store.getPlayers(conn.roomId);
  if (!room) return void fail(conn.socket, "INTERNAL", reqId);
  const me = players.find((p) => p.id === conn.playerId);
  if (!me || me.removed || !me.isHost) return void fail(conn.socket, "NOT_HOST", reqId);
  return { room, players };
}

/** The host check, and the room must be in the lobby. */
function lobbyHostContext(ctx: WsContext, conn: Conn) {
  const host = hostContext(ctx, conn);
  if (!host) return undefined;
  if (host.room.status !== "lobby") return void fail(conn.socket, "NOT_IN_LOBBY");
  return host;
}

/**
 * Loads the room's game state; a state this server cannot read ends the room (see `loadState`) and is answered with
 * STATE_UNSUPPORTED, followed by a broadcast of the ended room. Returns undefined when it has answered.
 */
function loadGame(
  ctx: WsContext,
  conn: Conn,
  room: RoomRow,
  reqId?: string,
): { state: GameState | null } | undefined {
  const loaded = loadState(ctx.store, room, ctx.now(), ctx.log);
  if (!loaded.ended) return { state: loaded.state };
  fail(conn.socket, "STATE_UNSUPPORTED", reqId);
  ctx.hub.broadcast(conn.roomId);
  return undefined;
}

function handleStart(ctx: WsContext, conn: Conn): void {
  const host = lobbyHostContext(ctx, conn);
  if (!host) return;
  const { room, players } = host;
  if (players.length < MIN_PLAYERS || players.length > MAX_PLAYERS)
    return fail(conn.socket, "NOT_ENOUGH_PLAYERS");
  const result = ctx.game.start(players, ctx.game.settings(room, null), ctx.rng);
  if (!result.ok) return fail(conn.socket, "START_FAILED");
  ctx.store.saveGame(conn.roomId, ctx.game.statusOf(result.state), result.state, ctx.now());
  ctx.hub.broadcast(conn.roomId);
}

/** `settings`: the host changes the lobby settings; only the given fields change. */
function handleSettings(ctx: WsContext, conn: Conn, patch: SettingsPatch): void {
  const host = lobbyHostContext(ctx, conn);
  if (!host) return;
  const defined = Object.fromEntries(Object.entries(patch).filter(([, v]) => v !== undefined));
  const merged = { ...ctx.game.settings(host.room, null), ...defined };
  if (!ctx.store.setSettings(conn.roomId, merged, ctx.now()))
    return fail(conn.socket, "NOT_IN_LOBBY");
  ctx.hub.broadcast(conn.roomId);
}

/** `transferHost`: a room matter, any room status (question 33): the role moves, the game state is not touched. */
function transferHost(
  ctx: WsContext,
  conn: Conn,
  players: PlayerRow[],
  playerId: string,
  reqId?: string,
): void {
  const target = players.find((p) => p.id === playerId);
  if (!target) return fail(conn.socket, "UNKNOWN_PLAYER", reqId);
  if (target.removed) return fail(conn.socket, "PLAYER_REMOVED", reqId);
  if (target.isHost) return fail(conn.socket, "ALREADY_HOST", reqId);
  // "Present" means connected right now (question 32)
  if (!ctx.hub.isConnected(conn.roomId, target.id)) return fail(conn.socket, "NOT_PRESENT", reqId);
  const done = ctx.store.transferHost(conn.roomId, conn.playerId, target.id, ctx.now());
  if (done !== "OK") return fail(conn.socket, done, reqId);
  ctx.hub.broadcast(conn.roomId);
}

/** `removePlayer` in the lobby: no game state, the row is deleted and the seat and name become free. */
function removeLobbyPlayer(
  ctx: WsContext,
  conn: Conn,
  players: PlayerRow[],
  playerId: string,
  reqId?: string,
): void {
  if (!players.some((p) => p.id === playerId)) return fail(conn.socket, "UNKNOWN_PLAYER", reqId);
  if (playerId === conn.playerId) return fail(conn.socket, "CANNOT_REMOVE_SELF", reqId);
  if (!ctx.store.removeLobbyPlayer(conn.roomId, playerId, ctx.now()))
    return fail(conn.socket, "INTERNAL", reqId);
  ctx.hub.disconnectPlayer(conn.roomId, playerId, WS_CLOSE_REMOVED);
  ctx.hub.broadcast(conn.roomId);
}

function handleHost(ctx: WsContext, conn: Conn, action: HostActionMessage, reqId?: string): void {
  const host = hostContext(ctx, conn, reqId);
  if (!host) return;
  const { room, players } = host;
  if (action.type === "transferHost")
    return transferHost(ctx, conn, players, action.playerId, reqId);
  if (action.type === "removePlayer" && room.status === "lobby")
    return removeLobbyPlayer(ctx, conn, players, action.playerId, reqId);
  if (room.status !== "playing" || !room.stateJson) return fail(conn.socket, "NOT_IN_GAME", reqId);
  if (action.type === "removePlayer") {
    const target = players.find((p) => p.id === action.playerId);
    if (!target) return fail(conn.socket, "UNKNOWN_PLAYER", reqId);
    if (target.id === conn.playerId) return fail(conn.socket, "CANNOT_REMOVE_SELF", reqId);
    if (target.removed) return fail(conn.socket, "PLAYER_REMOVED", reqId);
  }
  const loaded = loadGame(ctx, conn, room, reqId);
  if (!loaded) return;
  if (!loaded.state) return fail(conn.socket, "NOT_IN_GAME", reqId);
  const result = ctx.game.host(loaded.state, action, ctx.rng);
  if (!result.ok) return fail(conn.socket, result.code, reqId);
  const status = ctx.game.statusOf(result.state);
  if (action.type === "removePlayer") {
    // State and the `removed` row are written together; then the connection of the removed player ends
    ctx.store.removeGamePlayer(conn.roomId, action.playerId, status, result.state, ctx.now());
    ctx.hub.disconnectPlayer(conn.roomId, action.playerId, WS_CLOSE_REMOVED);
  } else {
    ctx.store.saveGame(conn.roomId, status, result.state, ctx.now());
  }
  ctx.hub.broadcast(conn.roomId);
}

function handleBackToLobby(ctx: WsContext, conn: Conn): void {
  const host = hostContext(ctx, conn);
  if (!host) return;
  if (host.room.status !== "finished") return fail(conn.socket, "NOT_FINISHED");
  // An unsupported state is rejected and deleted by loadState, so the lobby reset is skipped.
  if (!loadGame(ctx, conn, host.room)) return;
  if (!ctx.store.resetToLobby(conn.roomId, ctx.now())) return fail(conn.socket, "NOT_FINISHED");
  ctx.hub.broadcast(conn.roomId);
}

function handleAction(ctx: WsContext, conn: Conn, action: Action, reqId?: string): void {
  const room = ctx.store.getRoom(conn.roomId);
  if (!room) return fail(conn.socket, "INTERNAL", reqId);
  if (room.status !== "playing" || !room.stateJson) return fail(conn.socket, "NOT_IN_GAME", reqId);
  const loaded = loadGame(ctx, conn, room, reqId);
  if (!loaded) return;
  if (!loaded.state) return fail(conn.socket, "NOT_IN_GAME", reqId);
  const result = ctx.game.apply(loaded.state, conn.playerId, action, ctx.rng);
  if (!result.ok) return fail(conn.socket, result.code, reqId);
  // One accepted action is one write and one broadcast; a winner ends the game.
  ctx.store.saveGame(conn.roomId, ctx.game.statusOf(result.state), result.state, ctx.now());
  ctx.hub.broadcast(conn.roomId);
}

/** The setting fields of a `settings` message (everything but its type). */
function settingsPatch(msg: Extract<ClientMessage, { type: "settings" }>): SettingsPatch {
  const { type: _type, ...patch } = msg;
  return patch;
}

/** A message of an authenticated connection. */
function dispatch(ctx: WsContext, conn: Conn, msg: ClientMessage): void {
  switch (msg.type) {
    case "hello":
      return fail(conn.socket, "BAD_MESSAGE");
    case "start":
      return handleStart(ctx, conn);
    case "action":
      return handleAction(ctx, conn, msg.action, msg.reqId);
    case "settings":
      return handleSettings(ctx, conn, settingsPatch(msg));
    case "host":
      return handleHost(ctx, conn, msg.action, msg.reqId);
    case "backToLobby":
      return handleBackToLobby(ctx, conn);
  }
}

/** Pings every connection; one that missed two pongs in a row is cut off. */
function startHeartbeat(app: FastifyInstance, hub: Hub, intervalMs: number): void {
  const heartbeat = setInterval(() => {
    for (const conn of hub.all()) {
      if (conn.missedPongs >= MAX_MISSED_PONGS) {
        conn.socket.terminate();
      } else {
        conn.missedPongs += 1;
        conn.socket.ping();
      }
    }
  }, intervalMs);
  heartbeat.unref();
  app.addHook("onClose", async () => {
    clearInterval(heartbeat);
  });
}

export async function registerWebSocket(app: FastifyInstance, deps: WsDeps): Promise<void> {
  const { store, hub, joinLimiter } = deps;
  const ctx: WsContext = {
    store,
    hub,
    game: deps.game,
    rng: deps.rng,
    now: deps.now,
    log: app.log,
  };
  await app.register(websocket, { options: { maxPayload: 16 * 1024 } });
  startHeartbeat(app, hub, deps.heartbeatIntervalMs);

  app.get("/ws", { websocket: true }, (socket, request) => {
    const ip = clientIp(request.headers, request.ip, deps.trustProxyHeader);
    let conn: Conn | undefined;

    const rejectHello = (closeCode: number, countFailure: boolean): void => {
      clearTimeout(helloTimer);
      if (countFailure) joinLimiter.recordFailure(ip);
      fail(socket, "NOT_AUTHENTICATED");
      socket.close(closeCode);
    };

    if (joinLimiter.isBlocked(ip)) {
      fail(socket, "RATE_LIMITED");
      socket.close(WS_CLOSE_RATE_LIMITED);
      return;
    }

    const helloTimer = setTimeout(() => {
      if (!conn) rejectHello(WS_CLOSE_HELLO_RETRY, false);
    }, deps.helloTimeoutMs);
    let messageLimiter: TokenBucketLimiter | undefined;
    let rateLimited = false;

    socket.on("pong", () => {
      if (conn) conn.missedPongs = 0;
    });

    const onMessage = (data: Buffer, isBinary: boolean): void => {
      if (rateLimited) return;
      if (conn && messageLimiter && !messageLimiter.take()) {
        rateLimited = true;
        fail(socket, "RATE_LIMITED");
        socket.close(WS_CLOSE_RATE_LIMITED);
        return;
      }

      let json: unknown;
      try {
        json = isBinary ? undefined : JSON.parse(data.toString());
      } catch {
        json = undefined;
      }
      const parsed = clientMessageSchema.safeParse(json);

      if (!conn) {
        if (!parsed.success || parsed.data.type !== "hello")
          return rejectHello(WS_CLOSE_HELLO_RETRY, true);
        const roomId = normalizeRoomId(parsed.data.roomId);
        const playerId = authenticate(store, roomId, parsed.data.token);
        if (playerId === undefined) return rejectHello(WS_CLOSE_HELLO_FAILED, true);
        clearTimeout(helloTimer);
        conn = { socket, roomId, playerId, missedPongs: 0 };
        messageLimiter = new TokenBucketLimiter(
          MESSAGE_RATE_CAPACITY,
          MESSAGE_RATE_PER_SECOND,
          deps.now,
        );
        hub.register(conn);
        touch(ctx, roomId); // a connection counts as activity (the idle clock restarts when it ends)
        hub.broadcast(roomId); // snapshot for this player, presence update for the others
        return;
      }

      if (!parsed.success) return fail(socket, "BAD_MESSAGE");
      dispatch(ctx, conn, parsed.data);
    };

    socket.on("message", (data: Buffer, isBinary: boolean) => {
      try {
        onMessage(data, isBinary);
      } catch (err) {
        // Never let a handler error escape into the process; log identifiers only, no message text.
        app.log.error({ name: (err as Error).name }, "websocket handler error");
        fail(socket, "INTERNAL");
        if (!conn) {
          clearTimeout(helloTimer);
          socket.close(1011);
        }
      }
    });

    socket.on("close", () => {
      clearTimeout(helloTimer);
      if (conn && hub.unregister(conn)) {
        touch(ctx, conn.roomId);
        hub.broadcast(conn.roomId);
      }
    });
    socket.on("error", () => socket.terminate());
  });
}
