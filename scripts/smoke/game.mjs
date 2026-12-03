// The game over the real interfaces: three players, driven by the allowed flags.
import { createCode, check, getBoard, Client, until } from "./lib.mjs";

export async function gameSection({ port, post }) {
  console.log("== game: three players, buy and decline, turns by allowed flags");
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

  check(
    Object.values(g0.money).every((m) => m === 1500),
    "everybody starts with 1500",
  );

  let declined = 0;
  let bought = 0;
  let turnsEnded = 0;
  let probedWrongPhase = false;
  let firstRoll = true;
  let probedNotYourTurn = false;
  for (
    let action = 0;
    action < 300 && !(turnsEnded >= 6 && declined >= 1 && bought >= 1);
    action++
  ) {
    const g = clients[0].view.game;
    const version = clients[0].view.version;
    const me = g.activePlayerId;
    if (g.turnPhase === "auction" || g.turnPhase === "debt") {
      // Not the active player's move: whoever has an allowed flag acts (passes the auction, settles debt).
      const actor = clients.find((c) => {
        const x = c.view.game.allowed;
        return x.passAuction || x.payDebt || x.declareBankruptcy;
      });
      if (!actor) throw new Error("game: nobody can act in phase " + g.turnPhase);
      const x = actor.view.game.allowed;
      const t = x.passAuction ? "passAuction" : x.payDebt ? "payDebt" : "declareBankruptcy";
      const sq = g.auction ? board.squares[g.auction.square]?.id : undefined;
      actor.send({ type: "action", action: { type: t } });
      await Promise.all(clients.map((c) => c.until((v) => v.version > version, `action ${t}`)));
      if (t === "passAuction" && sq !== undefined && clients[0].view.game.turnPhase !== "auction")
        check(
          clients[0].view.game.owners[sq] === undefined,
          "everyone passed: the square stays free",
        );
      continue;
    }
    const active = byId[me];
    const a = active.view.game.allowed; // allowed is per viewer: read it from the active player's view
    if (!probedNotYourTurn) {
      probedNotYourTurn = true;
      const other = clients.find((c) => c !== active);
      const e = other.errors.length;
      other.send({ type: "action", action: { type: "rollDice" } });
      await until(() => other.errors.length > e, "NOT_YOUR_TURN");
      check(
        other.errors.at(-1).code === "NOT_YOUR_TURN",
        "a wrong player cannot roll (NOT_YOUR_TURN)",
      );
    }
    if (!probedWrongPhase && !a.rollDice && (g.turnPhase === "buy" || g.turnPhase === "end")) {
      probedWrongPhase = true;
      const e = active.errors.length;
      active.send({ type: "action", action: { type: "rollDice" } });
      await until(() => active.errors.length > e, "WRONG_PHASE");
      check(
        active.errors.at(-1).code === "WRONG_PHASE",
        "a roll outside phase roll is WRONG_PHASE",
      );
    }

    let type;
    let offer = null;
    if (a.buyProperty || a.declineProperty) {
      offer = g.offerSquare;
      const price = board.squares[offer].price;
      const wantBuy = declined >= 1 && bought === 0 && a.buyProperty && g.money[me] >= price;
      type = wantBuy ? "buyProperty" : "declineProperty";
    } else if (a.rollDice) type = "rollDice";
    else type = "endTurn";
    const from = g.positions[me];
    const moneyBefore = g.money[me];
    active.send({ type: "action", action: { type } });
    await Promise.all(clients.map((c) => c.until((v) => v.version > version, `action ${type}`)));
    const after = clients[0].view.game;
    check(
      new Set(clients.map((c) => c.view.version)).size === 1,
      `action ${action}: all clients see the same version`,
    );
    if (type === "rollDice") {
      const roll = after.lastRoll;
      if (firstRoll) {
        firstRoll = false;
        check(
          roll.playerId === me &&
            roll.from === from &&
            roll.total === roll.dice[0] + roll.dice[1] &&
            roll.to === (from + roll.total) % board.squares.length,
          `first roll ${roll.dice.join("+")} moves ${from} -> ${roll.to}`,
        );
      }
    } else if (type === "declineProperty") {
      declined++;
      if (declined === 1)
        check(after.owners[board.squares[offer].id] === undefined, "a declined square stays free");
    } else if (type === "buyProperty") {
      bought++;
      check(
        after.owners[board.squares[offer].id] === me &&
          after.money[me] === moneyBefore - board.squares[offer].price,
        "a bought square belongs to the buyer and costs its price",
      );
    } else turnsEnded++;
    check(
      Object.values(after.money).every((m) => m >= 0),
      `action ${action}: no negative money`,
    );
  }
  check(
    turnsEnded >= 6 && declined >= 1 && bought >= 1,
    `played ${turnsEnded} turns, ${declined} declined, ${bought} bought`,
  );
  const log = clients[0].view.game.log;
  check(
    Array.isArray(log) &&
      log.length > 0 &&
      log.every((e, i) => i === 0 || e.seq > log[i - 1].seq) &&
      log.some((e) => e.event.type === "diceRolled"),
    "the view carries a log with increasing seq and dice events",
  );
  const wire = clients.flatMap((c) => c.raw).join("\n");
  check(!wire.includes('"secret"'), 'no raw message contains "secret"');
  check(
    !wire.includes('"stateVersion"') && !wire.includes('"decks"') && !wire.includes("tokenHash"),
    "no raw message contains stateVersion, decks or a token hash",
  );
  check(
    clients.every((c) => c.errors.every((e) => e.code !== "INTERNAL")),
    "no INTERNAL errors in the game section",
  );
  for (const c of clients) c.ws.close();
}
