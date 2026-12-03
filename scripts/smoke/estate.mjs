// Estate over the real interfaces: mortgage, redeem, a refused build, supply and the event log.
import { createCode, check, getBoard, Client } from "./lib.mjs";

export async function estateSection({ port, post }) {
  console.log("== estate: two players, mortgage, redeem, refused build, supply, log");
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const created = await post("/api/rooms", { createCode, hostName: "Dora" });
  const roomId = created.body.roomId;
  const j = await post(`/api/rooms/${roomId}/join`, { name: "Emil" });
  const people = [created.body, j.body];
  const clients = await Promise.all(
    people.map(async (p, i) => {
      const c = new Client(["Dora", "Emil"][i], wsUrl);
      await c.ready;
      c.send({ type: "hello", roomId, token: p.playerToken });
      return c;
    }),
  );
  await Promise.all(clients.map((c) => c.until((v) => v.players.length === 2, "lobby")));
  clients[0].send({ type: "start" });
  await Promise.all(clients.map((c) => c.until((v) => v.status === "playing", "start")));
  const byId = Object.fromEntries(people.map((p, i) => [p.playerId, clients[i]]));

  const act = async (client, action) => {
    const version = client.view.version;
    client.send({ type: "action", action });
    await Promise.all(clients.map((c) => c.until((v) => v.version > version, action.type)));
  };
  const actorOf = () => {
    const g = clients[0].view.game;
    if (g.turnPhase === "auction") return byId[g.auction.bidderId];
    const id = g.turnPhase === "debt" ? g.debts[0].debtorId : g.activePlayerId;
    return byId[id];
  };

  // Play until the active player owns a square he may mortgage.
  let target;
  let actor;
  for (let i = 0; i < 300 && target === undefined; i++) {
    actor = actorOf();
    const a = actor.view.game.allowed;
    const board = getBoard(actor.view.game.boardId);
    const street = a.mortgage.find(
      (id) => board.squares.find((q) => q.id === id)?.kind === "property",
    );
    if (street !== undefined && !a.payDebt) {
      target = street;
      break;
    }
    let type;
    if (a.passAuction) type = "passAuction";
    else if (a.buyProperty) type = "buyProperty";
    else if (a.rollDice) type = "rollDice";
    else if (a.endTurn) type = "endTurn";
    else if (a.payDebt) type = "payDebt";
    else if (a.declareBankruptcy) type = "declareBankruptcy";
    else throw new Error("estate: no allowed action");
    await act(actor, { type });
  }
  check(target !== undefined, "a player owns a square he may mortgage");
  if (target === undefined) return;

  const me = actor.view.game.activePlayerId;
  const g1 = actor.view.game;
  check(
    g1.supply.houses === 32 && g1.supply.hotels === 12,
    "the supply is 32 houses and 12 hotels",
  );
  const terms = g1.terms[target];
  check(
    terms !== undefined && terms.mortgage > 0 && terms.redeem > terms.mortgage,
    "terms of the owned square are in the view",
  );
  check(!g1.allowed.build.includes(target), "build is not allowed on an incomplete group");
  const errs = actor.errors.length;
  actor.send({ type: "action", action: { type: "build", squareId: target } });
  await actor.until(() => actor.errors.length > errs, "GROUP_INCOMPLETE");
  check(
    actor.errors.at(-1).code === "GROUP_INCOMPLETE",
    "build on an incomplete group is GROUP_INCOMPLETE",
  );

  const before = g1.money[me];
  await act(actor, { type: "mortgage", squareId: target });
  const g2 = actor.view.game;
  check(
    g2.mortgaged.includes(target) && g2.money[me] === before + terms.mortgage,
    "mortgage pays terms.mortgage and marks the square",
  );
  await act(actor, { type: "redeem", squareId: target });
  const g3 = actor.view.game;
  check(
    !g3.mortgaged.includes(target) && g3.money[me] === before + terms.mortgage - terms.redeem,
    "redeem costs terms.redeem and lifts the mark",
  );

  const log = g3.log;
  const types = log.map((e) => e.event.type);
  check(
    log.every((e, i) => i === 0 || e.seq > log[i - 1].seq),
    "log seq is strictly increasing",
  );
  check(
    types.includes("diceRolled") &&
      types.includes("propertyBought") &&
      types.includes("mortgageTaken"),
    "log holds diceRolled, propertyBought and mortgageTaken",
  );

  const wire = clients.flatMap((c) => c.raw).join("\n");
  check(
    !wire.includes('"secret"') && !wire.includes('"decks"') && !wire.includes("tokenHash"),
    "nothing secret on the wire in the estate section",
  );
  check(
    clients.every((c) => c.errors.every((e) => e.code !== "INTERNAL")),
    "no INTERNAL errors in the estate section",
  );
  for (const c of clients) c.ws.close();
}
