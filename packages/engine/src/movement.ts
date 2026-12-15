import { isOwnable, type BoardDefinition } from "./board/types.js";
import { drawCard } from "./cards.js";
import { charge, debtTotal } from "./debt.js";
import { collectPot, paysIntoPot } from "./pot.js";
import { ferryCount, rentFor, utilityFactor } from "./rent.js";
import {
  CARD_FERRY_RENT_MULTIPLIER,
  CARD_UTILITY_DICE_MULTIPLIER,
  START_BONUS,
} from "./rules/constants.js";
import type { GameEvent, GameState, PlayerId, Rng } from "./types.js";

/** Puts the player on the jail square with 0 failed attempts; the turn can only be ended. */
export function sendToJail(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
  reason: "square" | "doubles" | "card",
  events: GameEvent[],
): GameState {
  const jailIndex = board.squares.findIndex((s) => s.kind === "jail");
  events.push({ type: "sentToJail", playerId, reason });
  return {
    ...state,
    positions: { ...state.positions, [playerId]: jailIndex },
    jail: { ...state.jail, [playerId]: 0 },
    doublesInTurn: 0,
    turnPhase: "end",
  };
}

/**
 * Moves the player by `total` squares (negative = backward, wrapping around), pays the start
 * bonus if a forward move passes or reaches the start square (never backward, not when it ends on a
 * go-to-jail square) and resolves the landing square. A card square draws a card (`rng` is used to
 * reshuffle an empty draw pile); a move made by a card (`viaCard`) never draws again.
 * Afterwards the phase is `buy`, jail, a bankruptcy follow-up, a debt, `roll` (extra roll after a
 * double) or `end`.
 */
export function moveAndResolve(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
  total: number,
  events: GameEvent[],
  rng: Rng,
  viaCard = false,
  nearest?: "ferry" | "utility",
): GameState {
  const size = board.squares.length;
  const from = state.positions[playerId] ?? 0;
  const to = (((from + total) % size) + size) % size;
  const square = board.squares[to]!;
  let s: GameState = { ...state, positions: { ...state.positions, [playerId]: to } };
  if (square.kind === "goToJail") return sendToJail(s, board, playerId, "square", events);
  if (total > 0 && from + total >= size) {
    s = { ...s, money: { ...s.money, [playerId]: (s.money[playerId] ?? 0) + START_BONUS } };
    events.push({ type: "passedStart", playerId, amount: START_BONUS });
  }
  const followUp = s.doublesInTurn > 0 ? "roll" : "end";
  if (square.kind === "card" && !viaCard)
    return drawCard(s, board, playerId, square.deckId, events, rng);
  if (square.kind === "tax") {
    return charge(
      s,
      board,
      [
        {
          debtorId: playerId,
          creditors: [{ playerId: null, amount: square.amount }],
          reason: "tax",
        },
      ],
      { type: "phase", phase: followUp },
      events,
      rng,
      (debt) => ({
        type: "taxPaid",
        playerId,
        square: to,
        amount: debtTotal(debt),
        toPot: paysIntoPot(s, "tax"),
      }),
    );
  }
  if (square.kind === "blank") {
    return { ...collectPot(s, playerId, to, events), turnPhase: followUp };
  }
  if (isOwnable(square)) {
    const owner = s.owners[square.id];
    if (owner === undefined) {
      events.push({ type: "propertyOffered", playerId, square: to, price: square.price });
      return { ...s, turnPhase: "buy" };
    }
    if (owner !== playerId && s.mortgaged.includes(square.id)) {
      events.push({ type: "rentWaived", playerId, ownerId: owner, square: to });
    } else if (owner !== playerId) {
      let amount: number;
      if (square.kind === "ferry") {
        const baseRent = rentFor(board, s, to);
        const multiplier = nearest === "ferry" ? CARD_FERRY_RENT_MULTIPLIER : 1;
        amount = baseRent * multiplier;
        events.push({
          type: "ferryRent",
          playerId,
          ownerId: owner,
          square: to,
          owned: ferryCount(board, s, owner),
          baseRent,
          multiplier,
          amount,
        });
      } else if (square.kind === "utility") {
        let total: number;
        let multiplier: number;
        if (nearest === "utility") {
          const d1 = rng.int(6) + 1;
          const d2 = rng.int(6) + 1;
          total = d1 + d2;
          multiplier = CARD_UTILITY_DICE_MULTIPLIER;
          events.push({ type: "utilityDiceRolled", playerId, dice: [d1, d2], total });
        } else {
          total = s.lastRoll?.total ?? 0;
          multiplier = utilityFactor(board, s, to);
        }
        amount = total * multiplier;
        events.push({
          type: "utilityRent",
          playerId,
          ownerId: owner,
          square: to,
          total,
          multiplier,
          amount,
        });
      } else {
        amount = rentFor(board, s, to);
      }
      return charge(
        s,
        board,
        [{ debtorId: playerId, creditors: [{ playerId: owner, amount }], reason: "rent" }],
        { type: "phase", phase: followUp },
        events,
        rng,
        (debt) => ({
          type: "rentPaid",
          playerId,
          ownerId: owner,
          square: to,
          amount: debtTotal(debt),
        }),
      );
    }
  }
  return { ...s, turnPhase: followUp };
}
