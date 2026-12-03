import type { BoardDefinition } from "./board/types.js";
import { drawCard } from "./cards.js";
import { charge, debtTotal } from "./debt.js";
import { rentFor } from "./rent.js";
import { START_BONUS } from "./rules/constants.js";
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
  if (square.kind === "property") {
    const owner = s.owners[square.id];
    if (owner === undefined) {
      events.push({ type: "propertyOffered", playerId, square: to, price: square.price });
      return { ...s, turnPhase: "buy" };
    }
    if (owner !== playerId && s.mortgaged.includes(square.id)) {
      events.push({ type: "rentWaived", playerId, ownerId: owner, square: to });
    } else if (owner !== playerId) {
      const amount = rentFor(board, s, to);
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
