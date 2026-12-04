// Trade over the real interfaces: a 100 K$ gift is offered, refused by a bystander, withdrawn,
// declined and finally accepted.
import { createCode, check, Client } from "./lib.mjs";

export async function tradeSection({ port, post }) {
  console.log("== trade: three players, gift offer, withdraw, decline, accept");
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const created = await post("/api/rooms", { createCode, hostName: "Dora" });
  const roomId = created.body.roomId;
  const people = [created.body];
  for (const name of ["Emil", "Fritz"]) {
    people.push((await post(`/api/rooms/${roomId}/join`, { name })).body);
  }
  const clients = await Promise.all(
    people.map(async (p, i) => {
      const c = new Client(["Dora", "Emil", "Fritz"][i], wsUrl);
      await c.ready;
      c.send({ type: "hello", roomId, token: p.playerToken });
      return c;
    }),
  );
  await Promise.all(clients.map((c) => c.until((v) => v.players.length === 3, "lobby")));
  clients[0].send({ type: "start" });
  await Promise.all(clients.map((c) => c.until((v) => v.status === "playing", "start")));
  const byId = Object.fromEntries(people.map((p, i) => [p.playerId, clients[i]]));

  const act = async (client, action) => {
    const version = client.view.version;
    client.send({ type: "action", action });
    await Promise.all(clients.map((c) => c.until((v) => v.version === version + 1, action.type)));
  };
  const expectError = async (client, action, code) => {
    const errs = client.errors.length;
    client.send({ type: "action", action });
    await client.until(() => client.errors.length > errs, code);
    check(client.errors.at(-1).code === code, `${action.type} is ${code}`);
  };

  const g0 = clients[0].view.game;
  const a = g0.activePlayerId;
  const [b, c] = g0.playerOrder.filter((p) => p !== a);
  const [ca, cb, cc] = [byId[a], byId[b], byId[c]];
  const gift = {
    type: "proposeTrade",
    partnerId: b,
    offer: { money: 100, squares: [], jailCards: 0 },
    request: { money: 0, squares: [], jailCards: 0 },
  };
  const money0 = { a: g0.money[a], b: g0.money[b] };

  await act(ca, gift);
  let g = ca.view.game;
  check(
    g.turnPhase === "trade" && g.trade?.toId === b,
    "an open offer puts the game in phase trade",
  );
  const tradeId = g.trade.id;
  await expectError(cc, { type: "acceptTrade", tradeId }, "NOT_YOUR_TURN");
  await expectError(ca, { type: "rollDice" }, "TRADE_PENDING");
  await act(ca, { type: "withdrawTrade" });
  check(
    ca.view.game.turnPhase === "roll" && ca.view.game.trade === null,
    "withdraw closes the offer",
  );

  await act(ca, gift);
  await act(cb, { type: "declineTrade", tradeId: cb.view.game.trade.id });
  check(
    cb.view.game.turnPhase === "roll" && cb.view.game.money[a] === money0.a,
    "decline closes the offer without a transfer",
  );

  await act(ca, gift);
  await act(cb, { type: "acceptTrade", tradeId: cb.view.game.trade.id });
  g = ca.view.game;
  check(
    g.turnPhase === "roll" && g.money[a] === money0.a - 100 && g.money[b] === money0.b + 100,
    "accept moves 100 K$ and returns to phase roll",
  );
  check(
    clients.every((x) => x.errors.every((e) => e.code !== "INTERNAL")),
    "no INTERNAL errors in the trade section",
  );
  for (const x of clients) x.ws.close();
}
