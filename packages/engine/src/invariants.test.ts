import { describe, expect, it } from "vitest";
import { defaultRules, getBoard, viewFor } from "./index.js";
import { playRandomGame } from "./playbot.js";

const size = getBoard("testbrett")!.squares.length;

describe("bot games", () => {
  for (const players of [2, 3, 4, 5, 6])
    for (const hostRate of [0, 0.05])
      it(`keeps invariants: ${players} players, hostRate ${hostRate}`, () => {
        for (let seed = 1; seed <= 15; seed++) {
          const opts = {
            seed,
            boardId: "testbrett",
            players,
            hostRate,
            rules: defaultRules,
            maxActions: 150,
          };
          const { final, steps } = playRandomGame(opts);
          expect(steps.length).toBeGreaterThan(0);
          for (const { before, after, action, host } of steps) {
            for (const pos of Object.values(after.positions)) {
              expect(pos).toBeGreaterThanOrEqual(0);
              expect(pos).toBeLessThan(size);
            }
            if (after.winnerIds.length === 0)
              expect(after.removedPlayerIds).not.toContain(after.activePlayerId);
            const delta = after.turn - before.turn;
            const changes = after.activePlayerId !== before.activePlayerId || delta !== 0;
            if (action.type === "endTurn" || action.type === "skipTurn") expect(delta).toBe(1);
            else if (action.type === "removePlayer" && after.winnerIds.length === 0)
              expect(delta).toBe(before.activePlayerId === action.playerId ? 1 : 0);
            else expect(changes && !host).toBe(false);
            for (const id of after.playerOrder)
              expect(JSON.stringify(viewFor(after, id))).not.toContain("secret");
          }
          expect(playRandomGame(opts).final).toEqual(final);
        }
      });
});
