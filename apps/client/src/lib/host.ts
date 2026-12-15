// Host controls: what to offer and which messages to send. Presentation only: whether an action is valid is
// decided by the server (host, room status, turn, target), never here. The `turn` of a skip always comes from
// the view, never from a calculation.
import type { ClientMessage, GameViewMessage, LobbySettings, RoomView } from "@kapitalist/shared";
import { isolatePlayerName } from "./player-name.js";

type Game = NonNullable<RoomView["game"]>;

export type PlayerStatus = "removed" | "bankrupt" | "active";

/** Display only: removed by the host, bankrupt, or still in. */
export function playerStatus(
  game: Pick<GameViewMessage, "removedPlayerIds" | "bankruptPlayerIds">,
  playerId: string,
): PlayerStatus {
  if (game.removedPlayerIds.includes(playerId)) return "removed";
  return game.bankruptPlayerIds.includes(playerId) ? "bankrupt" : "active";
}

export interface PlayerControls {
  /** "Zug beenden": the active player's row, running game only (the host may skip himself). */
  skip: boolean;
  /** "Entfernen": lobby or running game, not the own row, not already removed. */
  remove: boolean;
  /** "Zum Host machen": not the own row, not removed, only for a connected player (any room status). */
  transfer: boolean;
}

const none: PlayerControls = { skip: false, remove: false, transfer: false };

/** Per player id, what the host sees. Everybody else gets nothing. */
export function hostControls(view: RoomView): Record<string, PlayerControls> {
  const out: Record<string, PlayerControls> = {};
  for (const p of view.players) {
    if (!view.you.isHost) {
      out[p.id] = none;
      continue;
    }
    const mine = p.id === view.you.playerId;
    const game = view.game;
    const bankrupt = game?.bankruptPlayerIds.includes(p.id) ?? false;
    const removed = p.removed;
    const running = view.status === "playing" && game !== null && game.winnerIds.length === 0;
    out[p.id] = {
      skip: running && !removed && !bankrupt && game.activePlayerId === p.id,
      remove:
        !mine && !removed && !bankrupt && (view.status === "lobby" || view.status === "playing"),
      transfer: !mine && !removed && p.connected,
    };
  }
  return out;
}

/** "Zurück zur Lobby" is offered to the host after the end of the game. */
export function canBackToLobby(view: RoomView): boolean {
  return view.you.isHost && view.status === "finished";
}

export const skipMessage = (game: Pick<Game, "turn">): ClientMessage => ({
  type: "host",
  action: { type: "skipTurn", turn: game.turn },
});
export const removeMessage = (playerId: string): ClientMessage => ({
  type: "host",
  action: { type: "removePlayer", playerId },
});
export const transferMessage = (playerId: string): ClientMessage => ({
  type: "host",
  action: { type: "transferHost", playerId },
});
export const backToLobbyMessage = (): ClientMessage => ({ type: "backToLobby" });
export const settingsMessage = (patch: Partial<LobbySettings>): ClientMessage => ({
  type: "settings",
  ...patch,
});

/** "Annas", "Max'" (names ending in s, ß, x or z take only the apostrophe). */
export function genitive(name: string): string {
  return /[sßxz]$/i.test(name) ? `${name}'` : `${name}s`;
}

export const confirmSkipText = (name: string): string =>
  `${isolatePlayerName(genitive(name))} Zug beenden?`;

export const confirmRemoveText = (name: string, status: RoomView["status"]): string =>
  status === "lobby"
    ? `${isolatePlayerName(name)} entfernen? Der Platz wird frei, ${isolatePlayerName(name)} kann neu beitreten.`
    : `${isolatePlayerName(name)} entfernen? ${isolatePlayerName(name)} scheidet aus der Partie aus. Das lässt sich nicht rückgängig machen.`;

export const confirmTransferText = (name: string): string =>
  `${isolatePlayerName(name)} zum Host machen? Du verlierst die Host-Rechte (Zug beenden, Entfernen, Einstellungen). ${isolatePlayerName(name)} kann dich danach entfernen.`;

/** Name with the mark for removed players ("Anna (entfernt)"). */
export const nameWithMark = (name: string, removed: boolean): string =>
  removed ? `${name} (entfernt)` : name;
