import type { BoardDefinition } from "./board/types.js";
import { charge, debtTotal } from "./debt.js";
import { rentFor } from "./rent.js";
import { START_BONUS } from "./rules/constants.js";
import type { GameEvent, GameState, PlayerId } from "./types.js";

/** Puts the player on the jail square with 0 failed attempts; the turn can only be ended. */
export function sendToJail(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
  reason: "square" | "doubles",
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
 * Moves the player by `total` squares, pays the start bonus if the move passes or reaches the
 * start square (not when it ends on a go-to-jail square) and resolves the landing square.
 * Afterwards the phase is `buy`, jail, a bankruptcy follow-up, `roll` (extra roll after a double)
 * or `end`.
 */
export function moveAndResolve(
  state: GameState,
  board: BoardDefinition,
  playerId: PlayerId,
  total: number,
  events: GameEvent[],
): GameState {
  const size = board.squares.length;
  const from = state.positions[playerId] ?? 0;
  const to = (from + total) % size;
  const square = board.squares[to]!;
  let s: GameState = { ...state, positions: { ...state.positions, [playerId]: to } };
  if (square.kind === "goToJail") return sendToJail(s, board, playerId, "square", events);
  if (from + total >= size) {
    s = { ...s, money: { ...s.money, [playerId]: (s.money[playerId] ?? 0) + START_BONUS } };
    events.push({ type: "passedStart", playerId, amount: START_BONUS });
  }
  const followUp = s.doublesInTurn > 0 ? "roll" : "end";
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
