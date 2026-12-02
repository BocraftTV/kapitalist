import type { BoardDefinition } from "./board/types.js";
import { validateBoard } from "./board/validate.js";
import { getDecks } from "./boards/index.js";
import { validateDecks } from "./cards/validate.js";
import { defaultRules } from "./rules/defaults.js";
import { shuffle } from "./shuffle.js";
import { STATE_VERSION } from "./state-version.js";
import type { DeckId, GameState, PlayerId, Rng, RuleConfig, SetupResult } from "./types.js";

function isPlainObject(v: unknown): boolean {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export interface CreateGameInput {
  board: BoardDefinition;
  rules: RuleConfig;
  playerIds: PlayerId[];
  rng: Rng;
}

/**
 * Creates a new game. Placeholders (see docs/rules.md): turn order is the given seat order, the first
 * player starts, all tokens start on square 0. Decks come from `getDecks(board.id)`. The only use of `rng` is shuffling the decks.
 */
export function createGame(input: CreateGameInput): SetupResult {
  const { board, rules, playerIds, rng } = input;
  if (!isPlainObject(rules) || Object.keys(rules).some((k) => !Object.hasOwn(defaultRules, k)))
    return { ok: false, code: "INVALID_RULES" };
  const decks = getDecks(board.id) ?? [];
  if (!validateBoard(board).ok || !validateDecks(board, decks).ok)
    return { ok: false, code: "INVALID_BOARD" };
  if (
    playerIds.length < 2 ||
    playerIds.length > 6 ||
    playerIds.some((id) => typeof id !== "string" || id === "") ||
    new Set(playerIds).size !== playerIds.length
  )
    return { ok: false, code: "INVALID_PLAYERS" };

  const secretDecks: Record<DeckId, string[]> = {};
  for (const deck of decks)
    secretDecks[deck.id] = shuffle(
      deck.cards.map((c) => c.id),
      rng,
    );
  const positions: Record<PlayerId, number> = {};
  for (const id of playerIds) positions[id] = 0;
  const first = playerIds[0]!;
  const state: GameState = {
    boardId: board.id,
    rules: { ...rules },
    playerOrder: [...playerIds],
    activePlayerId: first,
    turnPhase: "roll",
    turn: 1,
    positions,
    lastRoll: null,
    rollSeq: 0,
    winnerIds: [],
    removedPlayerIds: [],
    secret: { decks: secretDecks },
    stateVersion: STATE_VERSION,
  };
  return {
    ok: true,
    state,
    events: [
      { type: "gameStarted", firstPlayerId: first },
      { type: "turnStarted", playerId: first, turn: 1 },
    ],
  };
}
