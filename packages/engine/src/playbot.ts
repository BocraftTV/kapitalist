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
import { tradeInterest } from "./trade.js";
import type { Square } from "./board/types.js";
import type {
  Action,
  GameEvent,
  GameState,
  GameView,
  HostAction,
  Rng,
  RuleConfig,
  TradeSide,
} from "./index.js";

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
  rules?: Partial<RuleConfig>;
  maxActions?: number;
  /** Stop once `state.turn` reaches this value (default: no limit). */
  maxTurns?: number;
  /** Chance (0-1) of a random host action (`skipTurn` or `removePlayer`) before a player action. */
  hostRate?: number;
  /** Chance (0-1) of proposing a random legal trade when one is available. */
  tradeRate?: number;
  /** Chance (0-1) of withdrawing an open offer as its proposer. */
  withdrawRate?: number;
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

const TRADE_RESERVE = 100;
const JAIL_CARD_VALUE = 50;

function price(sq: Square | undefined): number {
  return sq && (sq.kind === "property" || sq.kind === "ferry" || sq.kind === "utility")
    ? sq.price
    : 0;
}

function setSquares(board: { squares: Square[] }, key: string): Square[] {
  return board.squares.filter((o) => setKey(o) === key);
}

function sideValue(board: { squares: Square[] }, side: TradeSide): number {
  return (
    side.money +
    side.jailCards * JAIL_CARD_VALUE +
    side.squares.reduce((t, id) => t + price(board.squares.find((s) => s.id === id)), 0)
  );
}

/** Whether `actor` already proposed a trade since the last `turnStarted` in the log (none found: true). */
function proposedThisTurn(state: GameState, actor: string): boolean {
  for (let i = state.log.length - 1; i >= 0; i--) {
    const e = state.log[i]!.event;
    if (e.type === "turnStarted") return false;
    if (e.type === "tradeProposed" && e.playerId === actor) return true;
  }
  return true;
}

/** The recipient's answer to the open offer. */
function answerTrade(state: GameState, view: GameView, bot: Rng): Action {
  const trade = view.trade!;
  const me = trade.toId;
  if (!view.allowed.acceptTrade) return { type: "declineTrade", tradeId: trade.id };
  const board = getBoard(state.boardId)!;
  const owner = (id: string): string | undefined =>
    trade.offer.squares.includes(id)
      ? me
      : trade.request.squares.includes(id)
        ? trade.fromId
        : state.owners[id];
  const completes = trade.offer.squares.some((id) => {
    const key = setKey(board.squares.find((s) => s.id === id));
    return key !== undefined && setSquares(board, key).every((o) => owner(o.id) === me);
  });
  const breaks = trade.request.squares.some((id) => {
    const key = setKey(board.squares.find((s) => s.id === id));
    if (key === undefined) return false;
    const set = setSquares(board, key);
    return set.filter((o) => state.owners[o.id] === me).length >= set.length - 1;
  });
  const gain = sideValue(board, trade.offer) >= sideValue(board, trade.request);
  const ok = completes || (gain && !breaks);
  if (ok && bot.int(10) !== 0) return { type: "acceptTrade", tradeId: trade.id };
  return { type: "declineTrade", tradeId: trade.id };
}

/** Squares of `owner` that are tradeable and unmortgaged, in board order. */
function freeSquares(state: GameState, view: GameView, owner: string): Square[] {
  const board = getBoard(state.boardId)!;
  return board.squares.filter(
    (s) =>
      view.tradeable.includes(s.id) &&
      state.owners[s.id] === owner &&
      !state.mortgaged.includes(s.id),
  );
}

/** A trade that completes a set for the actor, or null. */
function setProposal(state: GameState, view: GameView, actor: string): Action | null {
  const board = getBoard(state.boardId)!;
  const cash = state.money[actor] ?? 0;
  const keys = [...new Set(board.squares.map(setKey).filter((k) => k !== undefined))];
  for (const key of keys) {
    const set = setSquares(board, key);
    if (!set.every((s) => view.tradeable.includes(s.id))) continue;
    const others = new Set(set.map((s) => state.owners[s.id]).filter((o) => o !== actor));
    if (others.size !== 1 || set.every((s) => state.owners[s.id] !== actor)) continue;
    const partner = [...others][0]!;
    if (!view.allowed.proposeTrade.includes(partner!)) continue;
    const wanted = set.filter((s) => state.owners[s.id] === partner);
    if (wanted.some((s) => state.mortgaged.includes(s.id))) continue;
    const worth = wanted.reduce((t, s) => t + price(s), 0);
    const money = Math.max(0, Math.min(Math.ceil(worth * 1.5), cash - TRADE_RESERVE));
    const squares: string[] = [];
    let value = money;
    if (value < worth) {
      for (const sq of freeSquares(state, view, actor)) {
        const k = setKey(sq);
        if (k === undefined || k === key || value >= worth) continue;
        const group = setSquares(board, k);
        const mine = group.every((o) => state.owners[o.id] === actor);
        const needed = group.some((o) => state.owners[o.id] === partner);
        if (mine || !needed) continue;
        squares.push(sq.id);
        value += price(sq);
      }
      if (value < worth) continue;
    }
    return {
      type: "proposeTrade",
      partnerId: partner,
      offer: { money, squares, jailCards: 0 },
      request: { money: 0, squares: wanted.map((s) => s.id), jailCards: 0 },
    };
  }
  return null;
}

/** In a debt the debtor cannot pay: sells one square at its price to the richest player who can pay. */
function debtProposal(state: GameState, view: GameView, actor: string, bot: Rng): Action | null {
  const mine = freeSquares(state, view, actor);
  if (mine.length === 0) return null;
  const sq = mine[bot.int(mine.length)]!;
  const buyers = view.allowed.proposeTrade
    .filter((id) => (state.money[id] ?? 0) >= price(sq))
    .sort((x, y) => (state.money[y] ?? 0) - (state.money[x] ?? 0));
  if (buyers.length === 0) return null;
  return {
    type: "proposeTrade",
    partnerId: buyers[0]!,
    offer: { money: 0, squares: [sq.id], jailCards: 0 },
    request: { money: price(sq), squares: [], jailCards: 0 },
  };
}

function randomSide(state: GameState, view: GameView, owner: string, bot: Rng): TradeSide {
  const squares = view.tradeable.filter((id) => state.owners[id] === owner);
  for (let i = squares.length - 1; i > 0; i--) {
    const j = bot.int(i + 1);
    [squares[i], squares[j]] = [squares[j]!, squares[i]!];
  }
  const cards = state.jailCards[owner]?.length ?? 0;
  return {
    money: bot.int((state.money[owner] ?? 0) + 1),
    squares: squares.slice(0, bot.int(squares.length + 1)),
    jailCards: bot.int(cards + 1),
  };
}

/** A random legal proposal, including assets that are usually ignored by the strategic bot. */
function randomProposal(state: GameState, view: GameView, actor: string, bot: Rng): Action | null {
  const board = getBoard(state.boardId)!;
  for (let attempt = 0; attempt < 12; attempt++) {
    const partnerId = pick(view.allowed.proposeTrade, bot);
    const offer = randomSide(state, view, actor, bot);
    const request = randomSide(state, view, partnerId, bot);
    if (
      offer.money === 0 &&
      offer.squares.length === 0 &&
      offer.jailCards === 0 &&
      request.money === 0 &&
      request.squares.length === 0 &&
      request.jailCards === 0
    )
      continue;
    const interest = tradeInterest(state, board, { offer, request });
    const actorCash = (state.money[actor] ?? 0) - offer.money + request.money;
    const partnerCash = (state.money[partnerId] ?? 0) - request.money + offer.money;
    if (actorCash < interest.from || partnerCash < interest.to) continue;
    return { type: "proposeTrade", partnerId, offer, request };
  }
  return null;
}

function pick(list: string[], bot: Rng): string {
  return list[bot.int(list.length)]!;
}

/** Picks a random legal action for the current actor (`actorOf`). */
export function chooseAction(state: GameState, bot: Rng, tradeRate = 0): Action {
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
  if (state.turnPhase === "trade") return answerTrade(state, view, bot);
  if (state.turnPhase === "debt") {
    if (!a.payDebt && a.proposeTrade.length > 0 && !proposedThisTurn(state, actor)) {
      if (tradeRate > 0 && bot.int(1000) < tradeRate * 1000) {
        const offer = randomProposal(state, view, actor, bot);
        if (offer) return offer;
      }
      const offer = debtProposal(state, view, actor, bot);
      if (offer) return offer;
    }
    if (a.payDebt) return { type: "payDebt" };
    if (a.sellBuilding.length > 0)
      return { type: "sellBuilding", squareId: pick(a.sellBuilding, bot) };
    if (a.mortgage.length > 0) return { type: "mortgage", squareId: pick(a.mortgage, bot) };
    if (a.declareBankruptcy) return { type: "declareBankruptcy" };
    throw new Error("no allowed action in debt");
  }
  if (a.rollDice || a.endTurn) {
    if (a.proposeTrade.length > 0 && !proposedThisTurn(state, actor)) {
      if (tradeRate > 0 && bot.int(1000) < tradeRate * 1000) {
        const offer = randomProposal(state, view, actor, bot);
        if (offer) return offer;
      }
      const offer = setProposal(state, view, actor);
      if (offer) return offer;
    }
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
  const tradeRate = opts.tradeRate ?? 0;
  const withdrawRate = opts.withdrawRate ?? 0;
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
    if (state.trade !== null && withdrawRate > 0 && bot.int(1000) < withdrawRate * 1000) {
      if (opts.freeze) deepFreeze(state);
      const playerId = state.trade.fromId;
      const action: Action = { type: "withdrawTrade" };
      const r = applyAction(state, playerId, action, rng);
      if (!r.ok) throw new Error(`action rejected: ${r.code}`);
      steps.push({ before: state, playerId, action, after: r.state, events: r.events });
      state = r.state;
      continue;
    }
    if (opts.freeze) deepFreeze(state);
    const action = chooseAction(state, bot, tradeRate);
    const playerId = actorOf(state);
    const r = applyAction(state, playerId, action, rng);
    if (!r.ok) throw new Error(`action rejected: ${r.code}`);
    steps.push({ before: state, playerId, action, after: r.state, events: r.events });
    state = r.state;
  }
  return { final: state, steps };
}
