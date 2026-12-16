import { isOwnable } from "./board/types.js";
import { getBoard } from "./boards/registry.js";
import { omit } from "./economy.js";
import { actorOf } from "./actor.js";
import { passAuction, placeBid, startAuction } from "./auction.js";
import { useJailCard } from "./cards.js";
import { build, sellBuilding } from "./building.js";
import { charge, debtTotal, declareBankruptcyAction, liquidationValue, payDebt } from "./debt.js";
import { paysIntoPot } from "./pot.js";
import { settle } from "./flow.js";
import { appendLog } from "./log.js";
import { mortgage, redeem } from "./mortgage.js";
import { moveAndResolve, sendToJail } from "./movement.js";
import { JAIL_FEE, MAX_DOUBLES, MAX_JAIL_ATTEMPTS } from "./rules/constants.js";
import { acceptTrade, declineTrade, proposeTrade, withdrawTrade } from "./trade.js";
import { nextTurn } from "./turn.js";
import type { Action, ActionResult, GameEvent, GameState, PlayerId, Rng } from "./types.js";

const fail = (code: Extract<ActionResult, { ok: false }>["code"]): ActionResult => ({
  ok: false,
  code,
});

/** Phase after a purchase decision: an extra roll after a double, else the end of the turn. */
const afterDecision = (state: GameState): GameState => ({
  ...state,
  turnPhase: state.doublesInTurn > 0 ? "roll" : "end",
});

/**
 * Applies one player's action. Rule violations are returned, never thrown. The input state is not
 * changed. Accepted results carry their events in the state log.
 */
export function applyAction(
  state: GameState,
  playerId: PlayerId,
  action: Action,
  rng: Rng,
): ActionResult {
  const result = applyActionInner(state, playerId, action, rng);
  return result.ok ? { ...result, state: appendLog(result.state, result.events) } : result;
}

function applyActionInner(
  state: GameState,
  playerId: PlayerId,
  action: Action,
  rng: Rng,
): ActionResult {
  if (state.winnerIds.length > 0) return fail("GAME_OVER");
  const trade = state.trade;
  if (trade !== null) {
    if (playerId === trade.fromId)
      return action.type === "withdrawTrade"
        ? withdrawTrade(state, playerId)
        : fail("TRADE_PENDING");
    if (playerId === trade.toId) {
      if (action.type === "acceptTrade") return acceptTrade(state, playerId, action.tradeId);
      if (action.type === "declineTrade") return declineTrade(state, playerId, action.tradeId);
      return fail("TRADE_PENDING");
    }
    return fail("NOT_YOUR_TURN");
  }
  if (playerId !== actorOf(state)) return fail("NOT_YOUR_TURN");
  switch (action.type) {
    case "rollDice": {
      if (state.turnPhase !== "roll") return fail("WRONG_PHASE");
      const board = getBoard(state.boardId);
      if (!board) return fail("UNKNOWN_BOARD");
      const d1 = rng.int(6) + 1;
      const d2 = rng.int(6) + 1;
      const total = d1 + d2;
      const isDouble = d1 === d2;
      const from = state.positions[playerId] ?? 0;
      const target = (from + total) % board.squares.length;
      const money = state.money[playerId] ?? 0;
      const attempts = state.jail[playerId];
      const inJail = attempts !== undefined;
      const lastAttempt = inJail && !isDouble && attempts + 1 >= MAX_JAIL_ATTEMPTS;
      const tripleDouble = !inJail && isDouble && state.doublesInTurn + 1 === MAX_DOUBLES;
      // Whether the token moves: not on a failed jail roll, not on the third double.
      const moves = inJail
        ? isDouble || (lastAttempt && money + liquidationValue(state, board, playerId) >= JAIL_FEE)
        : !tripleDouble;
      const to = moves && (!lastAttempt || money >= JAIL_FEE) ? target : from;
      const seq = state.rollSeq + 1;
      const events: GameEvent[] = [
        { type: "diceRolled", playerId, dice: [d1, d2], total, from, to },
      ];
      let s: GameState = {
        ...state,
        lastRoll: { seq, playerId, dice: [d1, d2], total, from, to },
        rollSeq: seq,
      };
      if (inJail) {
        if (isDouble) {
          events.push({ type: "jailEscaped", playerId });
          s = { ...s, jail: omit(s.jail, playerId), doublesInTurn: 0 };
        } else if (!lastAttempt) {
          events.push({ type: "jailRollFailed", playerId, attempts: attempts + 1 });
          return {
            ok: true,
            state: { ...s, jail: { ...s.jail, [playerId]: attempts + 1 }, turnPhase: "end" },
            events,
          };
        } else {
          events.push({ type: "jailRollFailed", playerId, attempts: MAX_JAIL_ATTEMPTS });
          s = { ...s, jail: omit(s.jail, playerId), doublesInTurn: 0 };
          return {
            ok: true,
            state: charge(
              s,
              board,
              [
                {
                  debtorId: playerId,
                  creditors: [{ playerId: null, amount: JAIL_FEE }],
                  reason: "jailFee",
                },
              ],
              { type: "move", steps: total },
              events,
              rng,
              (debt) => ({
                type: "jailFeePaid",
                playerId,
                amount: debtTotal(debt),
                forced: true,
                toPot: paysIntoPot(s, "jailFee"),
              }),
            ),
            events,
          };
        }
      } else if (tripleDouble) {
        return { ok: true, state: sendToJail(s, board, playerId, "doubles", events), events };
      } else {
        s = { ...s, doublesInTurn: isDouble ? state.doublesInTurn + 1 : 0 };
      }
      return { ok: true, state: moveAndResolve(s, board, playerId, total, events, rng), events };
    }
    case "buyProperty": {
      if (state.turnPhase !== "buy") return fail("WRONG_PHASE");
      const board = getBoard(state.boardId);
      if (!board) return fail("UNKNOWN_BOARD");
      const square = state.positions[playerId] ?? 0;
      const sq = board.squares[square];
      if (!isOwnable(sq)) return fail("WRONG_PHASE");
      const money = state.money[playerId] ?? 0;
      if (money < sq.price) return fail("NOT_ENOUGH_MONEY");
      const events: GameEvent[] = [{ type: "propertyBought", playerId, square, price: sq.price }];
      const s: GameState = {
        ...state,
        money: { ...state.money, [playerId]: money - sq.price },
        owners: { ...state.owners, [sq.id]: playerId },
      };
      return { ok: true, state: afterDecision(s), events };
    }
    case "declineProperty": {
      if (state.turnPhase !== "buy") return fail("WRONG_PHASE");
      const board = getBoard(state.boardId);
      if (!board) return fail("UNKNOWN_BOARD");
      const square = state.positions[playerId] ?? 0;
      const events: GameEvent[] = [{ type: "propertyDeclined", playerId, square }];
      // Declining starts an auction; the turn continues afterwards (`resume`).
      const decided = afterDecision(state);
      const started = startAuction(
        { ...decided, resume: { type: "phase", phase: decided.turnPhase as "roll" | "end" } },
        board,
        square,
        "declined",
        events,
      );
      return { ok: true, state: settle(started, board, events, rng), events };
    }
    case "payJailFee": {
      if (state.turnPhase !== "roll" || state.jail[playerId] === undefined)
        return fail("WRONG_PHASE");
      const money = state.money[playerId] ?? 0;
      if (money < JAIL_FEE) return fail("NOT_ENOUGH_MONEY");
      const events: GameEvent[] = [
        {
          type: "jailFeePaid",
          playerId,
          amount: JAIL_FEE,
          forced: false,
          toPot: paysIntoPot(state, "jailFee"),
        },
      ];
      const s: GameState = {
        ...state,
        pot: paysIntoPot(state, "jailFee") ? state.pot + JAIL_FEE : state.pot,
        money: { ...state.money, [playerId]: money - JAIL_FEE },
        jail: omit(state.jail, playerId),
      };
      return { ok: true, state: s, events };
    }
    case "endTurn": {
      if (state.turnPhase !== "end") return fail("WRONG_PHASE");
      const events: GameEvent[] = [{ type: "turnEnded", playerId, turn: state.turn }];
      return { ok: true, state: nextTurn(state, events), events };
    }
    case "build":
      return build(state, playerId, action.squareId);
    case "sellBuilding":
      return sellBuilding(state, playerId, action.squareId);
    case "mortgage":
      return mortgage(state, playerId, action.squareId);
    case "redeem":
      return redeem(state, playerId, action.squareId);
    case "payDebt":
      return payDebt(state, playerId, rng);
    case "declareBankruptcy":
      return declareBankruptcyAction(state, playerId, rng);
    case "bid":
      return placeBid(state, playerId, action.amount, rng);
    case "passAuction":
      return passAuction(state, playerId, rng);
    case "useJailCard":
      return useJailCard(state, playerId);
    case "proposeTrade":
      return proposeTrade(state, playerId, action.partnerId, action.offer, action.request);
    case "acceptTrade":
    case "declineTrade":
    case "withdrawTrade":
      return fail("WRONG_PHASE");
    default:
      return fail("UNKNOWN_ACTION");
  }
}
