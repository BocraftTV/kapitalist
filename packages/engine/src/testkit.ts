// Test helper (not in the build): builds a GameState on testbrett.
import { getDecks } from "./boards/index.js";
import { START_MONEY } from "./rules/constants.js";
import { defaultRules } from "./rules/defaults.js";
import { STATE_VERSION } from "./state-version.js";
import type {
  Auction,
  CardId,
  Debt,
  GameState,
  LogEntry,
  PlayerId,
  Resume,
  RuleConfig,
  Trade,
  SquareIndex,
  TurnPhase,
} from "./types.js";

export interface StateSpec {
  boardId?: string;
  players?: PlayerId[];
  active?: PlayerId;
  turnPhase?: TurnPhase;
  turn?: number;
  positions?: Record<PlayerId, SquareIndex>;
  removed?: PlayerId[];
  winners?: PlayerId[];
  rollSeq?: number;
  money?: Record<PlayerId, number>;
  owners?: Record<string, PlayerId>;
  jail?: Record<PlayerId, number>;
  bankrupt?: PlayerId[];
  doublesInTurn?: number;
  buildings?: Record<string, number>;
  mortgaged?: string[];
  interestDue?: string[];
  debts?: Debt[];
  resume?: Resume | null;
  auction?: Auction | null;
  auctionQueue?: SquareIndex[];
  trade?: Trade | null;
  tradeSeq?: number;
  jailCards?: Record<PlayerId, CardId[]>;
  log?: LogEntry[];
  rules?: Partial<RuleConfig>;
  pot?: number;
}

export function makeState(spec: StateSpec = {}): GameState {
  const players = spec.players ?? ["p1", "p2", "p3"];
  const boardId = spec.boardId ?? "testbrett";
  const decks = getDecks(boardId) ?? [];
  const positions: Record<PlayerId, SquareIndex> = {};
  const money: Record<PlayerId, number> = {};
  for (const id of players) {
    positions[id] = spec.positions?.[id] ?? 0;
    money[id] = spec.money?.[id] ?? START_MONEY;
  }
  return {
    boardId,
    rules: { ...defaultRules, ...spec.rules },
    pot: spec.pot ?? 0,
    playerOrder: [...players],
    activePlayerId: spec.active ?? players[0]!,
    turnPhase: spec.turnPhase ?? "roll",
    turn: spec.turn ?? 1,
    positions,
    lastRoll: null,
    rollSeq: spec.rollSeq ?? 0,
    winnerIds: spec.winners ?? [],
    removedPlayerIds: spec.removed ?? [],
    bankruptPlayerIds: spec.bankrupt ?? [],
    money,
    owners: { ...spec.owners },
    jail: { ...spec.jail },
    doublesInTurn: spec.doublesInTurn ?? 0,
    buildings: { ...spec.buildings },
    mortgaged: [...(spec.mortgaged ?? [])],
    interestDue: [...(spec.interestDue ?? [])],
    debts: [...(spec.debts ?? [])],
    resume: spec.resume ?? null,
    auction: spec.auction ?? null,
    auctionQueue: [...(spec.auctionQueue ?? [])],
    trade: spec.trade ?? null,
    tradeSeq: spec.tradeSeq ?? spec.trade?.id ?? 0,
    jailCards: { ...spec.jailCards },
    log: [...(spec.log ?? [])],
    logSeq: spec.log?.at(-1)?.seq ?? 0,
    secret: {
      decks: Object.fromEntries(decks.map((d) => [d.id, d.cards.map((c) => c.id)])),
      discards: Object.fromEntries(decks.map((d) => [d.id, []])),
    },
    stateVersion: STATE_VERSION,
  };
}
