// Host functions: remove, skip, win by removal, back to the lobby, second game.
import { createCode, check, Client, until } from "./lib.mjs";

export async function hostSection({ port, post }) {
  console.log("== host: removal, skipping, back to the lobby");
  const wsUrl = `ws://127.0.0.1:${port}/ws`;
  const names = ["Hanna", "Ida", "Jan", "Kai"];
  const created = await post("/api/rooms", { createCode, hostName: names[0] });
  const roomId = created.body.roomId;
  const people = [{ name: names[0], ...created.body }];
  for (const name of names.slice(1)) {
    const j = await post(`/api/rooms/${roomId}/join`, { name });
    people.push({ name, ...j.body });
  }
  const connect = async (p) => {
    const c = new Client(p.name, wsUrl);
    await c.ready;
    c.send({ type: "hello", roomId, token: p.playerToken });
    return c;
  };
  const [hanna, ida, jan, kai] = await Promise.all(people.map(connect));
  const all = [hanna, ida, jan, kai];
  await Promise.all(
    all.map((c) => c.until((v) => v.players.length === 4, "everybody in the lobby")),
  );
  check(hanna.view.gameNo === 1, "the lobby starts with game number 1");

  // removal in the lobby: Kai
  const kaiRaw = kai.raw.length;
  hanna.send({ type: "host", action: { type: "removePlayer", playerId: people[3].playerId } });
  await Promise.all(
    [hanna, ida, jan].map((c) => c.until((v) => v.players.length === 3, "Kai removed")),
  );
  await until(() => kai.closeCode !== undefined, "Kai's connection ends");
  check(kai.closeCode === 4004, "the removed lobby player's connection ends with 4004");
  check(kai.raw.length === kaiRaw, "the removed player gets no further snapshot");
  const kaiAgain = new Client("Kai again", wsUrl);
  await kaiAgain.ready;
  kaiAgain.send({ type: "hello", roomId, token: people[3].playerToken });
  await until(() => kaiAgain.closeCode !== undefined, "hello refused");
  check(
    kaiAgain.closeCode === 4001 && kaiAgain.errors[0]?.code === "NOT_AUTHENTICATED",
    "the removed player's token is worthless (hello: NOT_AUTHENTICATED, 4001)",
  );

  // start with three players
  hanna.send({ type: "start" });
  await Promise.all([hanna, ida, jan].map((c) => c.until((v) => v.status === "playing", "start")));
  const g1 = hanna.view.game;

  // skipping
  const turn = g1.turn;
  hanna.send({ type: "host", action: { type: "skipTurn", turn } });
  await Promise.all([hanna, ida, jan].map((c) => c.until((v) => v.game.turn === turn + 1, "skip")));
  check(
    [hanna, ida, jan].every((c) => c.view.game.activePlayerId !== g1.activePlayerId),
    "the host's skip passes the turn on for everybody",
  );
  const errs = hanna.errors.length;
  hanna.send({ type: "host", action: { type: "skipTurn", turn } });
  await until(() => hanna.errors.length > errs, "STALE_TURN");
  check(hanna.errors.at(-1).code === "STALE_TURN", "skipping the same turn twice is STALE_TURN");

  // removal in the running game: Jan
  const janRaw = jan.raw.length;
  hanna.send({ type: "host", action: { type: "removePlayer", playerId: people[2].playerId } });
  await Promise.all(
    [hanna, ida].map((c) => c.until((v) => v.game.removedPlayerIds.length === 1, "Jan removed")),
  );
  await until(() => jan.closeCode !== undefined, "Jan's connection ends");
  check(
    jan.closeCode === 4004 && jan.raw.length === janRaw,
    "the removed player's connection ends with 4004 and gets no further snapshot",
  );
  check(
    ida.view.players.find((p) => p.id === people[2].playerId).removed === true &&
      ida.view.game.activePlayerId !== people[2].playerId,
    "the removed player is marked and is not the active player",
  );

  // a win by removal: Hanna removes Ida, Hanna is the last player
  hanna.send({ type: "host", action: { type: "removePlayer", playerId: people[1].playerId } });
  await hanna.until((v) => v.status === "finished", "finished");
  check(
    hanna.view.game.winnerIds.length === 1 && hanna.view.game.winnerIds[0] === people[0].playerId,
    "removing down to one player ends the game with that player in winnerIds",
  );

  // back to the lobby, the removed rows are gone, a new game starts
  const versionEnd = hanna.view.version;
  hanna.send({ type: "backToLobby" });
  await hanna.until((v) => v.status === "lobby", "lobby again");
  check(
    hanna.view.gameNo === 2 &&
      hanna.view.game === null &&
      hanna.view.version === versionEnd + 1 &&
      hanna.view.players.length === 1 &&
      hanna.view.you.isHost,
    "back to the lobby: game number 2, no game, version keeps counting, removed players gone",
  );
  for (const name of ["Ida", "Jan"]) {
    const j = await post(`/api/rooms/${roomId}/join`, { name });
    check(j.status === 200, `${name} can join again under the freed name`);
  }
  await hanna.until((v) => v.players.length === 3, "three again");
  hanna.send({ type: "start" });
  await hanna.until((v) => v.status === "playing", "second game");
  check(
    hanna.view.gameNo === 2 &&
      hanna.view.game.turn === 1 &&
      hanna.view.game.removedPlayerIds.length === 0,
    "the second game is a fresh one (turn 1, nobody removed)",
  );
  const wire = all.flatMap((c) => c.raw).join("\n");
  check(!wire.includes('"secret"'), 'no raw message contains "secret"');
  check(
    !wire.includes('"stateVersion"') && !wire.includes('"decks"') && !wire.includes("tokenHash"),
    "no raw message contains stateVersion, decks or a token hash",
  );
  check(
    [hanna, ida, jan, kai, kaiAgain].every((c) => c.errors.every((e) => e.code !== "INTERNAL")),
    "no INTERNAL errors in the host section",
  );
  for (const c of [hanna, ida, jan, kai, kaiAgain]) c.ws.close();
}
