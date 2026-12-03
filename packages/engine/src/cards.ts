import { getBoard } from "./boards/registry.js";
import type { BoardDefinition } from "./board/types.js";
import { getDecks } from "./boards/index.js";
import type { CardEffect } from "./cards/types.js";
import { charge } from "./debt.js";
import { alivePlayers, omit } from "./economy.js";
import { moveAndResolve, sendToJail } from "./movement.js";
import { HOTEL_LEVEL } from "./rules/constants.js";
import { shuffle } from "./shuffle.js";
import type {
  ActionResult,
  CardId,
  DeckId,
  Debt,
  GameEvent,
  GameState,
  PlayerId,
  Rng,
} from "./types.js";

/** The deck that holds a card, or undefined for an unknown card. */
function deckOfCard(boardId: string, cardId: CardId): DeckId | undefined {
  return getDecks(boardId)?.find((d) => d.cards.some((c) => c.id === cardId))?.id;
}

/** Puts cards under the draw pile of their decks (bottom = end of the array). */
function putUnderDecks(state: GameState, cardIds: readonly CardId[]): GameState {
  const decks = { ...state.secret.decks };
  for (const cardId of cardIds) {
    const deckId = deckOfCard(state.boardId, cardId);
    if (deckId !== undefined) decks[deckId] = [...(decks[deckId] ?? []), cardId];
  }
  return { ...state, secret: { ...state.secret, decks } };
}

/** Phase after a card has resolved without further consequences. */
const followUpOf = (state: GameState): "roll" | "end" => (state.doublesInTurn > 0 ? "roll" : "end");

/** Number of houses and hotels the player's squares carry (a hotel counts only as a hotel). */
function buildingCosts(
  state: GameState,
  playerId: PlayerId,
  perHouse: number,
  perHotel: number,
): number {
  let total = 0;
  for (const [squareId, owner] of Object.entries(state.owners)) {
    if (owner !== playerId) continue;
    const level = state.buildings[squareId] ?? 0;
    total += level >= HOTEL_LEVEL ? perHotel : level * perHouse;
  }
  return total;
}

/** Debt towards the bank from a card, charged at once if affordable. */
function chargeBank(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
  amount: number,
  events: GameEvent[],
  rng: Rng,
): GameState {
  if (amount <= 0) return { ...state, turnPhase: followUpOf(state) };
  return charge(
    state,
    board,
    [{ debtorId: playerId, creditors: [{ playerId: null, amount }], reason: "card" }],
    { type: "phase", phase: followUpOf(state) },
    events,
    rng,
    () => ({ type: "cardPaid", playerId, creditorId: null, amount }),
  );
}

function applyEffect(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
  effect: CardEffect,
  events: GameEvent[],
  rng: Rng,
  cardId: CardId,
): GameState {
  const size = board.squares.length;
  const from = state.positions[playerId] ?? 0;
  switch (effect.type) {
    case "moveTo": {
      const target = board.squares.findIndex((sq) => sq.id === effect.squareId);
      if (target < 0) return { ...state, turnPhase: followUpOf(state) };
      const steps = (((target - from) % size) + size) % size || size;
      return moveAndResolve(state, board, playerId, steps, events, rng, true);
    }
    case "moveBy":
      return moveAndResolve(state, board, playerId, effect.steps, events, rng, true);
    case "moveToNearest": {
      let steps = 0;
      for (let i = 1; i <= size; i++)
        if (board.squares[(from + i) % size]!.kind === effect.kind) {
          steps = i;
          break;
        }
      if (steps === 0) return { ...state, turnPhase: followUpOf(state) };
      return moveAndResolve(state, board, playerId, steps, events, rng, true, effect.kind);
    }
    case "receive":
      events.push({ type: "cardReceived", playerId, amount: effect.amount });
      return {
        ...state,
        money: { ...state.money, [playerId]: (state.money[playerId] ?? 0) + effect.amount },
        turnPhase: followUpOf(state),
      };
    case "pay":
      return chargeBank(state, board, playerId, effect.amount, events, rng);
    case "payPerBuilding":
      return chargeBank(
        state,
        board,
        playerId,
        buildingCosts(state, playerId, effect.perHouse, effect.perHotel),
        events,
        rng,
      );
    case "goToJail":
      return sendToJail(state, board, playerId, "card", events);
    case "jailFree":
      events.push({ type: "jailCardKept", playerId, cardId });
      return {
        ...state,
        jailCards: {
          ...state.jailCards,
          [playerId]: [...(state.jailCards[playerId] ?? []), cardId],
        },
        turnPhase: followUpOf(state),
      };
    case "payEachPlayer": {
      const others = alivePlayers(state).filter((id) => id !== playerId);
      if (others.length === 0) return { ...state, turnPhase: followUpOf(state) };
      const total = effect.amount * others.length;
      if ((state.money[playerId] ?? 0) >= total)
        for (const creditorId of others)
          events.push({ type: "cardPaid", playerId, creditorId, amount: effect.amount });
      return charge(
        state,
        board,
        [
          {
            debtorId: playerId,
            creditors: others.map((id) => ({ playerId: id, amount: effect.amount })),
            reason: "card",
          },
        ],
        { type: "phase", phase: followUpOf(state) },
        events,
        rng,
      );
    }
    case "collectFromEachPlayer": {
      const alive = alivePlayers(state);
      const start = alive.indexOf(playerId);
      const payers = alive
        .map((_, i) => alive[(start + 1 + i) % alive.length]!)
        .filter((id) => id !== playerId);
      const debts: Debt[] = payers.map((debtorId) => ({
        debtorId,
        creditors: [{ playerId, amount: effect.amount }],
        reason: "card",
      }));
      return charge(
        state,
        board,
        debts,
        { type: "phase", phase: followUpOf(state) },
        events,
        rng,
        (debt) => ({
          type: "cardPaid",
          playerId: debt.debtorId,
          creditorId: playerId,
          amount: effect.amount,
        }),
      );
    }
  }
}

/**
 * Draws the top card of a deck and carries out its effect (R27-R32). An empty draw pile is rebuilt
 * from the discard pile with `rng` (event `deckShuffled`). A Freibrief stays with the player, every other card goes to the discard pile.
 */
export function drawCard(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
  deckId: DeckId,
  events: GameEvent[],
  rng: Rng,
): GameState {
  let s = state;
  let pile = s.secret.decks[deckId] ?? [];
  let discards = s.secret.discards[deckId] ?? [];
  if (pile.length === 0 && discards.length > 0) {
    pile = shuffle(discards, rng);
    discards = [];
    events.push({ type: "deckShuffled", deckId });
  }
  const cardId = pile[0];
  const def = getDecks(board.id)
    ?.find((d) => d.id === deckId)
    ?.cards.find((c) => c.id === cardId);
  if (cardId === undefined || !def) return { ...s, turnPhase: followUpOf(s) };
  const isFreibrief = def.effect.type === "jailFree";
  s = {
    ...s,
    secret: {
      decks: { ...s.secret.decks, [deckId]: pile.slice(1) },
      discards: { ...s.secret.discards, [deckId]: isFreibrief ? discards : [...discards, cardId] },
    },
  };
  events.push({ type: "cardDrawn", playerId, deckId, cardId, effect: def.effect });
  return applyEffect(s, board, playerId, def.effect, events, rng, cardId);
}

/** The player uses a held Freibrief before rolling: he is free and the card goes under its pile. */
export function useJailCard(state: GameState, playerId: PlayerId): ActionResult {
  if (state.turnPhase !== "roll" || state.activePlayerId !== playerId)
    return { ok: false, code: "WRONG_PHASE" };
  if (!getBoard(state.boardId)) return { ok: false, code: "UNKNOWN_BOARD" };
  const cardId = state.jailCards[playerId]?.[0];
  if (state.jail[playerId] === undefined || cardId === undefined)
    return { ok: false, code: "NO_JAIL_CARD" };
  const rest = (state.jailCards[playerId] ?? []).slice(1);
  const held =
    rest.length > 0 ? { ...state.jailCards, [playerId]: rest } : omit(state.jailCards, playerId);
  const s = putUnderDecks(
    { ...state, jailCards: held, jail: omit(state.jail, playerId), doublesInTurn: 0 },
    [cardId],
  );
  return { ok: true, state: s, events: [{ type: "jailCardUsed", playerId, cardId }] };
}

/** Whether the viewer may use a Freibrief right now. */
export function jailCardOptions(state: GameState, viewerId: PlayerId): boolean {
  return (
    state.winnerIds.length === 0 &&
    state.turnPhase === "roll" &&
    state.activePlayerId === viewerId &&
    state.jail[viewerId] !== undefined &&
    (state.jailCards[viewerId]?.length ?? 0) > 0
  );
}

/**
 * Takes the Freibrief cards away from a player who leaves the game. `heirId` is the single
 * creditor who inherits them, or `null` when they go back under their draw piles.
 */
export function releaseJailCards(
  state: GameState,
  playerId: PlayerId,
  heirId: PlayerId | null,
): GameState {
  const cards = state.jailCards[playerId];
  if (!cards || cards.length === 0) return state;
  const jailCards = omit(state.jailCards, playerId);
  if (heirId !== null)
    return {
      ...state,
      jailCards: { ...jailCards, [heirId]: [...(jailCards[heirId] ?? []), ...cards] },
    };
  return putUnderDecks({ ...state, jailCards }, cards);
}
