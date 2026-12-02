import { describe, expect, it } from "vitest";
import { defaultRules, getBoard, viewFor } from "./index.js";
import type { GameEvent } from "./index.js";
import { playRandomGame } from "./playbot.js";
import type { PlayOptions, Step } from "./playbot.js";

function sum(values: Record<string, number>): number {
  return Object.values(values).reduce((a, b) => a + b, 0);
}

function checkStep(step: Step, boardId: string, index: number, last: boolean): void {
  const { before, after, action, events } = step;
  const board = getBoard(boardId)!;
  const size = board.squares.length;
  const propertyIds = new Set(board.squares.filter((s) => s.kind === "property").map((s) => s.id));
  const gone = new Set([...after.removedPlayerIds, ...after.bankruptPlayerIds]);
  const running = after.winnerIds.length === 0;

  for (const m of Object.values(after.money)) {
    expect(Number.isInteger(m)).toBe(true);
    expect(m).toBeGreaterThanOrEqual(0);
  }
  for (const pos of Object.values(after.positions)) {
    expect(pos).toBeGreaterThanOrEqual(0);
    expect(pos).toBeLessThan(size);
  }
  for (const id of gone) expect(after.money[id]).toBe(0);
  for (const [squareId, owner] of Object.entries(after.owners)) {
    expect(propertyIds.has(squareId)).toBe(true);
    expect(after.playerOrder).toContain(owner);
    expect(gone.has(owner)).toBe(false);
  }
  for (const [id, attempts] of Object.entries(after.jail)) {
    expect(attempts).toBeGreaterThanOrEqual(0);
    expect(attempts).toBeLessThanOrEqual(2);
    expect(gone.has(id)).toBe(false);
  }
  if (running) {
    expect(gone.has(after.activePlayerId)).toBe(false);
    const a = viewFor(after, after.activePlayerId).allowed;
    expect(Object.values(a).some(Boolean)).toBe(true);
  }

  const bankruptEvent = events.some((e) => e.type === "bankrupt");
  const delta = after.turn - before.turn;
  switch (action.type) {
    case "endTurn":
    case "skipTurn":
      expect(delta).toBe(1);
      break;
    case "rollDice":
      if (bankruptEvent && running) expect(delta).toBe(1);
      else expect(delta).toBe(0);
      break;
    case "buyProperty":
    case "declineProperty":
    case "payJailFee":
      expect(delta).toBe(0);
      break;
    case "removePlayer":
      if (running) expect(delta).toBe(before.activePlayerId === action.playerId ? 1 : 0);
      break;
  }

  // Money conservation.
  let expected = 0;
  for (const e of events as GameEvent[]) {
    if (e.type === "passedStart") expected += e.amount;
    else if (e.type === "propertyBought") expected -= e.price;
    else if (e.type === "jailFeePaid") expected -= e.amount;
    else if (e.type === "bankrupt" && e.creditorId === null) expected -= e.money;
    else if (e.type === "playerRemoved") expected -= before.money[e.playerId]!;
  }
  expect(sum(after.money) - sum(before.money)).toBe(expected);

  if (index % 25 === 0 || last)
    for (const id of after.playerOrder)
      expect(JSON.stringify(viewFor(after, id))).not.toContain("secret");
}

function run(opts: PlayOptions) {
  const result = playRandomGame({ ...opts, freeze: true });
  result.steps.forEach((s, i) => checkStep(s, opts.boardId, i, i === result.steps.length - 1));
  return result;
}

const seen = new Set<string>();
function record(steps: Step[]): void {
  for (const s of steps)
    for (const e of s.events) {
      if (e.type === "jailFeePaid") seen.add(`jailFeePaid:${e.forced}`);
      else if (e.type === "sentToJail") seen.add(`sentToJail:${e.reason}`);
      else seen.add(e.type);
    }
}

describe("bot games on testbrett", () => {
  for (const players of [2, 3, 4, 5, 6])
    for (const hostRate of [0, 0.05])
      it(`ends with one winner: ${players} players, hostRate ${hostRate}`, () => {
        for (let seed = 1; seed <= 20; seed++) {
          const opts = {
            seed,
            boardId: "testbrett",
            players,
            hostRate,
            rules: defaultRules,
            maxActions: 5000,
          };
          const { final, steps } = run(opts);
          record(steps);
          expect(final.winnerIds).toHaveLength(1);
          const winner = final.winnerIds[0]!;
          expect(final.removedPlayerIds).not.toContain(winner);
          expect(final.bankruptPlayerIds).not.toContain(winner);
          expect(playRandomGame(opts).final).toEqual(final);
        }
      });

  it("covers the main events across all games", () => {
    for (const key of [
      "propertyBought",
      "propertyDeclined",
      "rentPaid",
      "jailFeePaid:true",
      "jailFeePaid:false",
      "jailEscaped",
      "sentToJail:doubles",
      "sentToJail:square",
      "bankrupt",
    ])
      expect(seen.has(key), key).toBe(true);
  });
});

describe("bot games on lindenhafen", () => {
  for (const players of [2, 3, 4, 5, 6])
    it(`keeps invariants: ${players} players`, () => {
      for (let seed = 1; seed <= 10; seed++) {
        const opts = {
          seed,
          boardId: "lindenhafen",
          players,
          rules: defaultRules,
          maxActions: 600,
        };
        const { final } = run(opts);
        expect(playRandomGame(opts).final).toEqual(final);
      }
    });
});
