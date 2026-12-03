// Test helper (not in the build): plays random legal games over the real engine, for invariant tests.
import {
  applyAction,
  applyHostAction,
  createGame,
  createSeededRng,
  defaultRules,
  viewFor,
} from "./index.js";
import { actorOf } from "./actor.js";
import { getBoard } from "./boards/registry.js";
import type { Square } from "./board/types.js";
import type { Action, GameEvent, GameState, HostAction, Rng, RuleConfig } from "./index.js";

export interface Step {
  before: GameState;
  playerId: string;
  action: Action | HostAction;
  /** True for a host action; `playerId` is then the active player at that time. */
  host?: boolean;
  after: GameState;
  events: GameEvent[];
}

export interface PlayOptions {
  seed: number;
  boardId: string;
  players: number;
  rules?: RuleConfig;
  maxActions?: number;
  /** Stop once `state.turn` reaches this value (default: no limit). */
  maxTurns?: number;
  /** Chance (0-1) of a random host action (`skipTurn` or `removePlayer`) before a player action. */
  hostRate?: number;
  /** Deep-freeze the state before each apply, so any mutation throws. */
  freeze?: boolean;
}

const ids = ["p1", "p2", "p3", "p4", "p5", "p6"];

const BUILD_RESERVE = 100;

/** Key of the set a square belongs to (street group, all ferries, all utilities), or undefined. */
function setKey(sq: Square | undefined): string | undefined {
  if (!sq) return undefined;
  if (sq.kind === "property") return `group:${sq.groupId}`;
  if (sq.kind === "ferry") return "ferry";
  if (sq.kind === "utility") return "utility";
  return undefined;
}

/** Whether `playerId` already owns another square of the set of `squareIndex`. */
function ownsGroupPeer(state: GameState, playerId: string, squareIndex: number): boolean {
  const board = getBoard(state.boardId)!;
  const key = setKey(board.squares[squareIndex]);
  if (key === undefined) return false;
  return board.squares.some((o) => setKey(o) === key && state.owners[o.id] === playerId);
}

/** Whether another player holds a square of the set of `squareIndex` (the full set is out of reach). */
function groupBlocked(state: GameState, playerId: string, squareIndex: number): boolean {
  const board = getBoard(state.boardId)!;
  const key = setKey(board.squares[squareIndex]);
  if (key === undefined) return false;
  return board.squares.some((o) => {
    const owner = setKey(o) === key ? state.owners[o.id] : undefined;
    return owner !== undefined && owner !== playerId;
  });
}

function pick(list: string[], bot: Rng): string {
  return list[bot.int(list.length)]!;
}

/** Picks a random legal action for the current actor (`actorOf`). */
export function chooseAction(state: GameState, bot: Rng): Action {
  const actor = actorOf(state);
  const view = viewFor(state, actor);
  const a = view.allowed;
  if (state.turnPhase === "auction") {
    const auction = view.auction;
    const wanted = auction !== null && ownsGroupPeer(state, actor, auction.square);
    if (a.bid && auction && (wanted || bot.int(10) < 3)) {
      const money = state.money[actor] ?? 0;
      // Bid up to roughly half the cash, at least the minimum; keep bids on the step grid.
      const limit = Math.max(auction.minBid, Math.floor(money / 2));
      const span = Math.max(0, Math.min(limit, money) - auction.minBid);
      const amount = auction.minBid + (span > 0 ? bot.int(span + 1) : 0);
      return { type: "bid", amount: Math.min(amount, money) };
    }
    if (a.passAuction) return { type: "passAuction" };
    throw new Error("no allowed action in auction");
  }
  if (state.turnPhase === "debt") {
    if (a.payDebt) return { type: "payDebt" };
    if (a.sellBuilding.length > 0)
      return { type: "sellBuilding", squareId: pick(a.sellBuilding, bot) };
    if (a.mortgage.length > 0) return { type: "mortgage", squareId: pick(a.mortgage, bot) };
    if (a.declareBankruptcy) return { type: "declareBankruptcy" };
    throw new Error("no allowed action in debt");
  }
  if (a.rollDice || a.endTurn) {
    const money = state.money[actor] ?? 0;
    if (a.build.length > 0 && money >= BUILD_RESERVE && bot.int(10) < 8)
      return { type: "build", squareId: pick(a.build, bot) };
    if (a.redeem.length > 0 && money >= BUILD_RESERVE && bot.int(10) < 2)
      return { type: "redeem", squareId: pick(a.redeem, bot) };
    if (a.mortgage.length > 0 && bot.int(20) === 0)
      return { type: "mortgage", squareId: pick(a.mortgage, bot) };
    if (a.sellBuilding.length > 0 && bot.int(20) === 0)
      return { type: "sellBuilding", squareId: pick(a.sellBuilding, bot) };
  }
  if (a.useJailCard && bot.int(2) === 0) return { type: "useJailCard" };
  if (a.payJailFee && bot.int(2) === 0) return { type: "payJailFee" };
  if (a.rollDice) return { type: "rollDice" };
  if (a.declineProperty) {
    const offer = view.offerSquare;
    const blocked = offer !== null && groupBlocked(state, actor, offer);
    const wanted = state.boardId === "lindenhafen" ? !blocked || bot.int(10) < 3 : bot.int(10) < 8;
    return a.buyProperty && wanted ? { type: "buyProperty" } : { type: "declineProperty" };
  }
  if (a.endTurn) return { type: "endTurn" };
  throw new Error("no allowed action");
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value)) deepFreeze(v);
  }
  return value;
}

export function playRandomGame(opts: PlayOptions): { final: GameState; steps: Step[] } {
  const rules = opts.rules ?? defaultRules;
  const rng = createSeededRng(opts.seed);
  const bot: Rng = createSeededRng(opts.seed ^ 0x9e3779b9);
  const board = getBoard(opts.boardId)!;
  const setupRng = createSeededRng(opts.seed ^ 0x51ed270b);
  const created = createGame({
    board,
    rules,
    playerIds: ids.slice(0, opts.players),
    rng: setupRng,
  });
  if (!created.ok) throw new Error(`createGame failed: ${created.code}`);
  let state = created.state;
  const steps: Step[] = [];
  const max = opts.maxActions ?? 5000;
  const hostRate = opts.hostRate ?? 0;
  for (let i = 0; i < max && state.winnerIds.length === 0; i++) {
    if (opts.maxTurns !== undefined && state.turn >= opts.maxTurns) break;
    if (hostRate > 0 && bot.int(1000) < hostRate * 1000) {
      if (opts.freeze) deepFreeze(state);
      const alive = state.playerOrder.filter(
        (p) => !state.removedPlayerIds.includes(p) && !state.bankruptPlayerIds.includes(p),
      );
      const action: HostAction =
        bot.int(2) === 0
          ? { type: "skipTurn", turn: state.turn }
          : { type: "removePlayer", playerId: alive[bot.int(alive.length)]! };
      const r = applyHostAction(state, action, rng);
      if (!r.ok) throw new Error(`host action rejected: ${r.code}`);
      steps.push({
        before: state,
        playerId: state.activePlayerId,
        action,
        host: true,
        after: r.state,
        events: r.events,
      });
      state = r.state;
      continue;
    }
    if (opts.freeze) deepFreeze(state);
    const action = chooseAction(state, bot);
    const playerId = actorOf(state);
    const r = applyAction(state, playerId, action, rng);
    if (!r.ok) throw new Error(`action rejected: ${r.code}`);
    steps.push({ before: state, playerId, action, after: r.state, events: r.events });
    state = r.state;
  }
  return { final: state, steps };
}
