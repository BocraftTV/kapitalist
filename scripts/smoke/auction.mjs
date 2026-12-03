// Auctions over the real interfaces: a declined offer is auctioned, two players bid, then an auction
// where everybody passes. Also notes a drawn card (opportunistic).
import { createCode, check, getBoard, Client } from "./lib.mjs";

export async function auctionSection({ port, post }) {
  console.log("== auction: three players, decline, bids by allowed flags, all-pass auction");
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const names = ["Fritz", "Gerda", "Hans"];
  const created = await post("/api/rooms", { createCode, hostName: names[0] });
  const roomId = created.body.roomId;
  const people = [created.body];
  for (const name of names.slice(1)) {
    const j = await post(`/api/rooms/${roomId}/join`, { name });
    people.push(j.body);
  }
  const clients = await Promise.all(
    people.map(async (p, i) => {
      const c = new Client(names[i], wsUrl);
      await c.ready;
      c.send({ type: "hello", roomId, token: p.playerToken });
      return c;
    }),
  );
  const byId = Object.fromEntries(people.map((p, i) => [p.playerId, clients[i]]));
  await Promise.all(clients.map((c) => c.until((v) => v.players.length === 3, "lobby")));
  clients[0].send({ type: "start" });
  await Promise.all(clients.map((c) => c.until((v) => v.status === "playing", "start")));
  const board = getBoard(clients[0].view.game.boardId);

  let bidsInAuction = 0;
  let wonChecked = false;
  let noBidsChecked = false;
  let bidAuctions = 0;
  let cardSeen = false;
  let cardCountsChanged = false;
  let lastSeq = -1;
  for (let i = 0; i < 300 && !(wonChecked && noBidsChecked); i++) {
    const prev = clients[0].view.game;
    const version = clients[0].view.version;
    let actor;
    if (prev.turnPhase === "auction") actor = byId[prev.auction.bidderId];
    else if (prev.turnPhase === "debt") actor = byId[prev.debts[0].debtorId];
    else actor = byId[prev.activePlayerId];
    const a = actor.view.game.allowed;
    let action;
    if (a.bid || a.passAuction) {
      // First auction: two bids by different players, then everybody passes. Later ones: all pass.
      const bidNow = a.bid && bidAuctions === 0 && bidsInAuction < 2;
      if (bidNow) {
        action = { type: "bid", amount: prev.auction.minBid };
        bidsInAuction++;
      } else action = { type: "passAuction" };
    } else if (a.declineProperty) action = { type: "declineProperty" };
    else if (a.rollDice) action = { type: "rollDice" };
    else if (a.endTurn) action = { type: "endTurn" };
    else if (a.payDebt) action = { type: "payDebt" };
    else if (a.declareBankruptcy) action = { type: "declareBankruptcy" };
    else throw new Error("auction: no allowed action");
    actor.send({ type: "action", action });
    await Promise.all(clients.map((c) => c.until((v) => v.version > version, action.type)));
    const g = clients[0].view.game;
    const fresh = g.log.filter((e) => e.seq > lastSeq);
    if (g.log.length > 0) lastSeq = g.log.at(-1).seq;
    for (const { event } of fresh) {
      if (event.type === "auctionStarted" && event.reason === "declined" && bidAuctions === 0)
        bidsInAuction = 0;
      if (event.type === "auctionWon") {
        bidAuctions++;
        const sqId = board.squares[event.square].id;
        if (!wonChecked) {
          wonChecked = true;
          check(
            g.owners[sqId] === event.playerId &&
              g.money[event.playerId] === prev.money[event.playerId] - event.amount &&
              event.amount === prev.auction.highBid,
            "the auction winner owns the square and paid the high bid",
          );
        }
      }
      if (event.type === "auctionEnded" && event.reason === "noBids" && wonChecked) {
        noBidsChecked = true;
        check(
          g.owners[board.squares[event.square].id] === undefined,
          "an auction where everybody passes leaves the square free",
        );
      }
      if (event.type === "cardDrawn") {
        cardSeen = true;
        if (JSON.stringify(g.deckCounts) !== JSON.stringify(prev.deckCounts))
          cardCountsChanged = true;
      }
    }
  }
  check(wonChecked && noBidsChecked, "one auction with a winner and one without were played");
  if (cardSeen) check(cardCountsChanged, "a drawn card changes deckCounts");
  else console.log("note no card was drawn in this game (opportunistic check skipped)");
  check(
    clients.every((c) => c.errors.every((e) => e.code !== "INTERNAL")),
    "no INTERNAL errors in the auction section",
  );
  for (const c of clients) c.ws.close();
}
