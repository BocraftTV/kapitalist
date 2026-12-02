// The placeholder game over the real interfaces: three players, two full rounds.
import { createCode, check, getBoard, Client, until } from "./lib.mjs";

export async function gameSection({ port, post }) {
  console.log("== game: three players, two rounds of roll and end turn");
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const names = ["Anna", "Ben", "Cara"];
  const created = await post("/api/rooms", { createCode, hostName: names[0] });
  const roomId = created.body.roomId;
  const people = [{ name: names[0], ...created.body }];
  for (const name of names.slice(1)) {
    const j = await post(`/api/rooms/${roomId}/join`, { name });
    people.push({ name, ...j.body });
  }
  const clients = await Promise.all(
    people.map(async (p) => {
      const c = new Client(p.name, wsUrl);
      await c.ready;
      c.send({ type: "hello", roomId, token: p.playerToken });
      return c;
    }),
  );
  const byId = Object.fromEntries(people.map((p, i) => [p.playerId, clients[i]]));
  await Promise.all(clients.map((c) => c.until((v) => v.players.length === 3, "lobby")));
  clients[0].send({ type: "start" });
  await Promise.all(clients.map((c) => c.until((v) => v.status === "playing", "start")));
  const g0 = clients[0].view.game;
  const board = getBoard(g0.boardId);
  check(
    board !== undefined && g0.playerOrder.length === 3 && g0.turn === 1,
    "the game starts with three players on the room's board",
  );
  check(
    g0.turnPhase === "roll" && g0.playerOrder.every((id) => g0.positions[id] === 0),
    "everybody starts on square 0, the first player has to roll",
  );

  for (let step = 0; step < 6; step++) {
    const g = clients[0].view.game;
    const active = byId[g.activePlayerId];
    const other = clients.find((c) => c !== active);
    if (step === 0) {
      const e = other.errors.length;
      other.send({ type: "action", action: { type: "rollDice" } });
      await until(() => other.errors.length > e, "NOT_YOUR_TURN");
      check(
        other.errors.at(-1).code === "NOT_YOUR_TURN",
        "a wrong player cannot roll (NOT_YOUR_TURN)",
      );
    }
    const from = g.positions[g.activePlayerId];
    const turn = g.turn;
    active.send({ type: "action", action: { type: "rollDice" } });
    await Promise.all(clients.map((c) => c.until((v) => v.game.turnPhase === "end", "roll")));
    const roll = active.view.game.lastRoll;
    check(
      roll.playerId === g.activePlayerId &&
        roll.from === from &&
        roll.total === roll.dice[0] + roll.dice[1] &&
        roll.to === (from + roll.total) % board.squares.length &&
        active.view.game.positions[g.activePlayerId] === roll.to,
      `turn ${turn}: roll ${roll.dice.join("+")} moves ${from} -> ${roll.to}`,
    );
    check(
      new Set(clients.map((c) => c.view.version)).size === 1,
      `turn ${turn}: all clients see the same version`,
    );
    if (step === 0) {
      const e = active.errors.length;
      active.send({ type: "action", action: { type: "rollDice" } });
      await until(() => active.errors.length > e, "WRONG_PHASE");
      check(active.errors.at(-1).code === "WRONG_PHASE", "a second roll is WRONG_PHASE");
    }
    active.send({ type: "action", action: { type: "endTurn" } });
    await Promise.all(clients.map((c) => c.until((v) => v.game.turn === turn + 1, "turn end")));
    check(
      clients[0].view.game.activePlayerId !== g.activePlayerId &&
        clients[0].view.game.turnPhase === "roll",
      `turn ${turn}: the turn passed on`,
    );
  }
  const wire = clients.flatMap((c) => c.raw).join("\n");
  check(!wire.includes('"secret"'), 'no raw message contains "secret"');
  check(
    clients.every((c) => c.errors.every((e) => e.code !== "INTERNAL")),
    "no INTERNAL errors in the game section",
  );
  for (const c of clients) c.ws.close();
}
