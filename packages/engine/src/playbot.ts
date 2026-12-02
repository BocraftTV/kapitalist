// Test helper (not in the build): plays random legal games over the real engine, for invariant tests.
import {
  applyAction,
  applyHostAction,
  createGame,
  createSeededRng,
  defaultRules,
  viewFor,
} from "./index.js";
import { getBoard } from "./board-data.js";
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
  /** Chance (0-1) of a random host action (`skipTurn` or `removePlayer`) before a player action. */
  hostRate?: number;
  /** Deep-freeze the state before each apply, so any mutation throws. */
  freeze?: boolean;
}

const ids = ["p1", "p2", "p3", "p4", "p5", "p6"];

/** Picks a random legal action for the active player. */
export function chooseAction(state: GameState, bot: Rng): Action {
  const a = viewFor(state, state.activePlayerId).allowed;
  if (a.payJailFee && bot.int(2) === 0) return { type: "payJailFee" };
  if (a.rollDice) return { type: "rollDice" };
  if (a.declineProperty)
    return a.buyProperty && bot.int(10) < 8 ? { type: "buyProperty" } : { type: "declineProperty" };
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
  const created = createGame({ board, rules, playerIds: ids.slice(0, opts.players), rng });
  if (!created.ok) throw new Error(`createGame failed: ${created.code}`);
  let state = created.state;
  const steps: Step[] = [];
  const max = opts.maxActions ?? 5000;
  const hostRate = opts.hostRate ?? 0;
  for (let i = 0; i < max && state.winnerIds.length === 0; i++) {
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
    const playerId = state.activePlayerId;
    const r = applyAction(state, playerId, action, rng);
    if (!r.ok) throw new Error(`action rejected: ${r.code}`);
    steps.push({ before: state, playerId, action, after: r.state, events: r.events });
    state = r.state;
  }
  return { final: state, steps };
}
