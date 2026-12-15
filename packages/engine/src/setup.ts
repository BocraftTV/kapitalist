import type { BoardDefinition } from "./board/types.js";
import { validateBoard } from "./board/validate.js";
import { getDecks } from "./boards/index.js";
import { validateDecks } from "./cards/validate.js";
import { START_MONEY } from "./rules/constants.js";
import { defaultRules } from "./rules/defaults.js";
import { appendLog } from "./log.js";
import { shuffle } from "./shuffle.js";
import { STATE_VERSION } from "./state-version.js";
import type {
  DeckId,
  GameEvent,
  GameState,
  PlayerId,
  Rng,
  RuleConfig,
  SetupResult,
} from "./types.js";

function isPlainObject(v: unknown): boolean {
  if (typeof v !== "object" || v === null || Array.isArray(v)) return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

export interface CreateGameInput {
  board: BoardDefinition;
  rules: Partial<RuleConfig>;
  playerIds: PlayerId[];
  rng: Rng;
}

/**
 * Creates a new game (docs/rules.md section 3). `rng` is used only for shuffling: first the turn
 * order, then the decks. The first player of the shuffled order starts; everyone has the start
 * money and stands on square 0.
 */
export function createGame(input: CreateGameInput): SetupResult {
  const { board, rules, playerIds, rng } = input;
  if (!isPlainObject(rules) || Object.keys(rules).some((k) => !Object.hasOwn(defaultRules, k)))
    return { ok: false, code: "INVALID_RULES" };
  if (rules.pot !== undefined && typeof rules.pot !== "boolean")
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

  const playerOrder = shuffle(playerIds, rng);
  const secretDecks: Record<DeckId, string[]> = {};
  for (const deck of decks)
    secretDecks[deck.id] = shuffle(
      deck.cards.map((c) => c.id),
      rng,
    );
  const discards: Record<DeckId, string[]> = {};
  for (const deck of decks) discards[deck.id] = [];
  const positions: Record<PlayerId, number> = {};
  const money: Record<PlayerId, number> = {};
  for (const id of playerOrder) {
    positions[id] = 0;
    money[id] = START_MONEY;
  }
  const first = playerOrder[0]!;
  const state: GameState = {
    boardId: board.id,
    rules: { ...defaultRules, ...rules },
    pot: 0,
    playerOrder,
    activePlayerId: first,
    turnPhase: "roll",
    turn: 1,
    positions,
    lastRoll: null,
    rollSeq: 0,
    winnerIds: [],
    removedPlayerIds: [],
    bankruptPlayerIds: [],
    money,
    owners: {},
    jail: {},
    doublesInTurn: 0,
    buildings: {},
    mortgaged: [],
    interestDue: [],
    debts: [],
    resume: null,
    auction: null,
    auctionQueue: [],
    trade: null,
    tradeSeq: 0,
    jailCards: {},
    log: [],
    logSeq: 0,
    secret: { decks: secretDecks, discards },
    stateVersion: STATE_VERSION,
  };
  const events: GameEvent[] = [
    { type: "gameStarted", firstPlayerId: first },
    { type: "turnStarted", playerId: first, turn: 1 },
  ];
  return { ok: true, state: appendLog(state, events), events };
}
