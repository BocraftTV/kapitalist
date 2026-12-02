import type { HttpErrorCode, WsErrorCode } from "@kapitalist/shared";

export type ClientHttpError = HttpErrorCode | "NETWORK";

export const httpErrorText: Record<ClientHttpError, string> = {
  VALIDATION: "Bitte Eingaben prüfen (Name: 1–16 Zeichen).",
  BAD_CREATE_CODE: "Der Erstell-Code ist falsch.",
  ROOM_NOT_FOUND: "Diesen Raum gibt es nicht.",
  ROOM_NOT_JOINABLE: "Die Partie hat schon begonnen.",
  ROOM_FULL: "Der Raum ist voll (höchstens 6 Spieler).",
  NAME_TAKEN: "Dieser Name ist im Raum schon vergeben.",
  RATE_LIMITED: "Zu viele Fehlversuche. Bitte später erneut versuchen.",
  NOT_FOUND: "Nicht gefunden.",
  INTERNAL: "Serverfehler. Bitte später erneut versuchen.",
  NETWORK: "Keine Verbindung zum Server.",
};

export const wsErrorText: Record<WsErrorCode, string> = {
  BAD_MESSAGE: "Ungültige Nachricht.",
  NOT_AUTHENTICATED: "Nicht angemeldet.",
  RATE_LIMITED: "Zu viele Fehlversuche. Bitte später erneut versuchen.",
  NOT_HOST: "Das darf nur der Host.",
  NOT_IN_LOBBY: "Die Partie läuft schon.",
  NOT_IN_GAME: "Es läuft gerade keine Partie.",
  NOT_ENOUGH_PLAYERS: "Zum Starten braucht es mindestens 2 Spieler.",
  START_FAILED: "Die Partie konnte nicht gestartet werden.",
  INTERNAL: "Serverfehler.",
  STATE_UNSUPPORTED: "Dieser Spielstand passt nicht zu dieser Version. Die Partie wurde beendet.",
  NOT_FINISHED: "Die Partie läuft noch.",
  CANNOT_REMOVE_SELF: "Gib erst die Host-Rolle ab, dann kann dich der neue Host entfernen.",
  ALREADY_HOST: "Das ist schon der Host.",
  NOT_PRESENT: "Dieser Spieler ist gerade nicht verbunden.",
  NOT_YOUR_TURN: "Du bist nicht am Zug.",
  WRONG_PHASE: "Das geht in dieser Phase nicht.",
  GAME_OVER: "Die Partie ist beendet.",
  UNKNOWN_ACTION: "Unbekannte Aktion.",
  UNKNOWN_BOARD: "Unbekanntes Spielbrett.",
  STALE_TURN: "Der Zug hat inzwischen gewechselt.",
  UNKNOWN_PLAYER: "Dieser Spieler ist nicht mehr dabei.",
  PLAYER_REMOVED: "Dieser Spieler ist nicht mehr dabei.",
  NOT_ENOUGH_MONEY: "Dafür reicht dein Geld nicht.",
};
