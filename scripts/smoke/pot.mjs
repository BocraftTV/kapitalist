// Pot variant: lobby setting (host only), start values, a few actions, a room without the setting.
import { createCode, check, Client, until } from "./lib.mjs";

async function makeRoom(post, wsUrl, names) {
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
  await Promise.all(clients.map((c) => c.until((v) => v.players.length === names.length, "lobby")));
  return { people, clients };
}

export async function potSection({ port, post }) {
  console.log("== pot: lobby setting, start values, consistency");
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const room = await makeRoom(post, wsUrl, ["Pia", "Quirin"]);
  const [host, guest] = room.clients;
  const byId = Object.fromEntries(room.people.map((p, i) => [p.playerId, room.clients[i]]));
  check(host.view.settings.pot === false, "the pot is off by default in the lobby");

  const e = guest.errors.length;
  guest.send({ type: "settings", pot: true });
  await until(() => guest.errors.length > e, "NOT_HOST");
  check(guest.errors.at(-1).code === "NOT_HOST", "settings from a non-host are NOT_HOST");

  host.send({ type: "settings", pot: true });
  await Promise.all(
    room.clients.map((c) => c.until((v) => v.settings.pot === true, "pot setting visible")),
  );
  check(true, "the host's pot setting reaches both players");

  host.send({ type: "start" });
  await Promise.all(room.clients.map((c) => c.until((v) => v.status === "playing", "start")));
  check(
    host.view.game.pot === 0 && host.view.settings.pot === true,
    "the pot game starts with game.pot 0 and settings.pot true",
  );

  let sawPotEvent = false;
  let consistent = true;
  for (let i = 0; i < 60; i++) {
    const g = host.view.game;
    if (host.view.status !== "playing") break;
    const version = host.view.version;
    let actor;
    let type;
    if (g.turnPhase === "auction" || g.turnPhase === "debt") {
      actor = room.clients.find((c) => {
        const x = c.view.game.allowed;
        return x.passAuction || x.payDebt || x.declareBankruptcy;
      });
      if (!actor) break;
      const x = actor.view.game.allowed;
      type = x.passAuction ? "passAuction" : x.payDebt ? "payDebt" : "declareBankruptcy";
    } else {
      actor = byId[g.activePlayerId];
      const a = actor.view.game.allowed;
      type = a.declineProperty
        ? "declineProperty"
        : a.rollDice
          ? "rollDice"
          : a.endTurn
            ? "endTurn"
            : undefined;
      if (!type) break;
    }
    actor.send({ type: "action", action: { type } });
    await Promise.all(room.clients.map((c) => c.until((v) => v.version > version, type)));
    const after = host.view.game;
    if (!Number.isInteger(after.pot) || after.pot < 0) consistent = false;
    const events = after.log.filter((l) => l.seq > (g.log.at(-1)?.seq ?? 0)).map((l) => l.event);
    const won = events.some((ev) => ev.type === "potWon");
    const paid = events.some((ev) => ev.toPot === true);
    if (won || paid) sawPotEvent = true;
    if (paid && !won && after.pot <= 0) consistent = false;
    if (events.some((ev) => ev.type === "potWon" && !(ev.amount > 0))) consistent = false;
  }
  check(consistent, "the pot stays a non-negative integer and matches pot events");
  if (!sawPotEvent) console.log("note no toPot/potWon event appeared in this short game");

  const wire = room.clients.flatMap((c) => c.raw).join("\n");
  check(!wire.includes('"secret"'), 'no raw message contains "secret" (pot room)');
  check(
    room.clients.every((c) => c.errors.every((x) => x.code !== "INTERNAL")),
    "no INTERNAL errors in the pot room",
  );
  for (const c of room.clients) c.ws.close();

  // second room without the setting
  const plain = await makeRoom(post, wsUrl, ["Rolf", "Sina"]);
  plain.clients[0].send({ type: "start" });
  await Promise.all(plain.clients.map((c) => c.until((v) => v.status === "playing", "start")));
  const v = plain.clients[0].view;
  check(
    v.game.pot === null && v.settings.pot === false,
    "a room without the setting has game.pot null and settings.pot false",
  );
  const wire2 = plain.clients.flatMap((c) => c.raw).join("\n");
  check(!wire2.includes('"secret"'), 'no raw message contains "secret" (plain room)');
  check(
    plain.clients.every((c) => c.errors.every((x) => x.code !== "INTERNAL")),
    "no INTERNAL errors in the plain room",
  );
  for (const c of plain.clients) c.ws.close();
}
