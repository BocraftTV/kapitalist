import {
  applyAction,
  applyHostAction,
  createGame,
  defaultRules,
  getBoard,
  DEFAULT_BOARD_ID,
  viewFor,
} from "@kapitalist/engine";
import type {
  Action,
  ActionResult,
  GameState,
  GameView,
  HostAction,
  Rng,
  RuleConfig,
} from "@kapitalist/engine";
import { lobbySettingsSchema } from "@kapitalist/shared";
import type { LobbySettings } from "@kapitalist/shared";
import type { PlayerRow, RoomRow } from "./store.js";

/**
 * The seam between the server and a game engine. The hub and the socket handlers only know this interface,
 * so the room logic stays the same when the game changes.
 */
export interface GameHook {
  /** Creates the game for the players in seat order. */
  start(
    players: PlayerRow[],
    settings: LobbySettings,
    rng: Rng,
  ): { ok: true; state: GameState } | { ok: false };
  apply(state: GameState, playerId: string, action: Action, rng: Rng): ActionResult;
  host(state: GameState, action: HostAction, rng: Rng): ActionResult;
  /** What one player may see of the state. */
  view(state: GameState, playerId: string): GameView;
  isRemoved(state: GameState, playerId: string): boolean;
  /** The room status that goes with a state. */
  statusOf(state: GameState): "playing" | "finished";
  /** Lobby: the stored choice; running game: the values in the state. */
  settings(room: RoomRow, state: GameState | null): LobbySettings;
}

function asRecord(raw: unknown): Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

export const DEFAULT_SETTINGS: LobbySettings = { pot: defaultRules.pot };

function storedSettings(room: RoomRow): LobbySettings {
  let raw: unknown = {};
  try {
    raw = JSON.parse(room.settingsJson) as unknown;
  } catch {
    raw = {};
  }
  return lobbySettingsSchema
    .catch(DEFAULT_SETTINGS)
    .parse({ ...DEFAULT_SETTINGS, ...asRecord(raw) });
}

export const kapitalistGame: GameHook = {
  start(players, settings, rng) {
    const board = getBoard(DEFAULT_BOARD_ID);
    if (!board) return { ok: false };
    const rules: RuleConfig = { ...defaultRules, ...settings };
    const result = createGame({ board, rules, playerIds: players.map((p) => p.id), rng });
    return result.ok ? { ok: true, state: result.state } : { ok: false };
  },
  apply: (state, playerId, action, rng) => applyAction(state, playerId, action, rng),
  host: (state, action, rng) => applyHostAction(state, action, rng),
  view: (state, playerId) => viewFor(state, playerId),
  // Only host removal counts. Bankrupt players keep their connection as spectators.
  isRemoved: (state, playerId) => state.removedPlayerIds.includes(playerId),
  statusOf: (state) => (state.winnerIds.length > 0 ? "finished" : "playing"),
  settings(room, state) {
    // Pick the lobby keys explicitly: rules may hold fields that are no lobby setting.
    if (state) return lobbySettingsSchema.catch(DEFAULT_SETTINGS).parse({ pot: state.rules.pot });
    return storedSettings(room);
  },
};
