// Builds RoomView snapshots for every layout-check screen with the real engine (packages/engine/dist).
// States are hand-built (like engine/src/testkit.ts makeState, but on lindenhafen) and then driven
// through applyAction with a fixed-dice Rng, so log, allowed and phases are engine-made.
import * as E from "../../packages/engine/dist/index.js";

export const ROOM = "K7M2XQ";
export const PLAYERS = [
  { id: "p1", name: "Anna" },
  { id: "p2", name: "Benedikt" },
  { id: "p3", name: "Clara" },
  { id: "p4", name: "Dominika-Lou" },
];
const ids = PLAYERS.map((p) => p.id);

function diceRng(faces) {
  let i = 0;
  return {
    int(max) {
      if (max === 6 && i < faces.length) return faces[i++] - 1;
      return 0;
    },
  };
}

function makeState(spec = {}) {
  const decks = E.getDecks("lindenhafen") ?? [];
  const positions = {},
    money = {};
  for (const id of ids) {
    positions[id] = spec.positions?.[id] ?? 0;
    money[id] = spec.money?.[id] ?? E.START_MONEY;
  }
  return {
    boardId: "lindenhafen",
    rules: { ...E.defaultRules, ...spec.rules },
    pot: spec.pot ?? 0,
    playerOrder: [...ids],
    activePlayerId: spec.active ?? "p1",
    turnPhase: spec.turnPhase ?? "roll",
    turn: spec.turn ?? 14,
    positions,
    lastRoll: null,
    rollSeq: 0,
    winnerIds: spec.winners ?? [],
    removedPlayerIds: [],
    bankruptPlayerIds: spec.bankrupt ?? [],
    money,
    owners: { ...spec.owners },
    jail: { ...spec.jail },
    doublesInTurn: 0,
    buildings: { ...spec.buildings },
    mortgaged: [...(spec.mortgaged ?? [])],
    interestDue: [],
    debts: [],
    resume: null,
    auction: null,
    auctionQueue: [],
    trade: null,
    tradeSeq: 0,
    jailCards: { ...spec.jailCards },
    log: [],
    logSeq: 0,
    secret: {
      decks: Object.fromEntries(decks.map((d) => [d.id, d.cards.map((c) => c.id)])),
      discards: Object.fromEntries(decks.map((d) => [d.id, []])),
    },
    stateVersion: E.STATE_VERSION,
  };
}

function act(state, pid, action, faces = []) {
  const r = E.applyAction(state, pid, action, diceRng(faces));
  if (!r.ok) throw new Error(`${pid} ${action.type}: ${r.code}`);
  return r.state;
}

// A believable mid-game: owners, buildings, mortgages, jail card.
const midOwners = {
  gerbergasse: "p1",
  brunnenhof: "p1",
  kranufer: "p1",
  lotsenplatz: "p2",
  fischmarkt: "p1",
  "anleger-sued": "p1",
  "kraftwerk-am-kai": "p1",
  fliederweg: "p3",
  rosenbogen: "p3",
  "am-gewaechshaus": "p3",
  hoersaalgasse: "p2",
  bibliotheksplatz: "p2",
  laborstrasse: "p2",
  hallenring: "p4",
  messeturm: "p4",
  "anleger-nord": "p2",
  sternwarte: "p4",
  boersenplatz: "p3",
  kontorhaus: "p1",
  "palais-am-teich": "p4",
};
const midSpec = {
  rules: { pot: true },
  pot: 350,
  owners: midOwners,
  buildings: {
    gerbergasse: 3,
    brunnenhof: 4,
    fliederweg: 5,
    rosenbogen: 5,
    "am-gewaechshaus": 4,
    hoersaalgasse: 2,
    bibliotheksplatz: 2,
    laborstrasse: 3,
  },
  mortgaged: ["kontorhaus", "messeturm", "kraftwerk-am-kai"],
  money: { p1: 1240, p2: 860, p3: 2315, p4: 95 },
  positions: { p1: 0, p2: 11, p3: 11, p4: 24 },
  jailCards: { p1: ["x"] },
};

function room(state, you, extra = {}) {
  return {
    roomId: ROOM,
    status: extra.status ?? "playing",
    version: extra.version ?? 42,
    you: { playerId: you, isHost: you === "p1" },
    players: PLAYERS.map((p, i) => ({
      ...p,
      seat: i,
      isHost: p.id === "p1",
      connected: p.id !== "p3",
      removed: false,
    })),
    settings: { pot: false },
    gameNo: 1,
    publicUrl: null,
    endReason: extra.endReason ?? null,
    game: state === null ? null : E.viewFor(state, you),
  };
}

export function buildViews() {
  const v = {};
  // Plain game: p1 rolled 3+4 to card? no: roll onto an own square so phase "end", then a real log.
  const play = (money, stopOnDebt) => {
    let s = makeState({ ...midSpec, money });
    s.jailCards = {}; // keep card cases simple
    s = act(s, "p1", { type: "rollDice" }, [2, 4]); // 0 -> 6 kranufer (own) -> end
    // Play a few more real turns for a longer log, ending on p1's turn in "roll".
    const faces = [
      [1, 2],
      [2, 4],
      [3, 5],
      [1, 3],
      [2, 2],
      [4, 1],
      [6, 2],
      [1, 4],
      [3, 3],
      [5, 1],
    ];
    let f = 0;
    for (let n = 0; n < 60 && f < faces.length; n++) {
      const who = E.applyAction ? s.activePlayerId : null;
      const al = E.viewFor(s, who).allowed;
      if (s.turnPhase === "end") s = act(s, who, { type: "endTurn" });
      else if (al.buyProperty) s = act(s, who, { type: "buyProperty" });
      else if (al.rollDice) s = act(s, who, { type: "rollDice" }, faces[f++]);
      else if (s.turnPhase === "debt") {
        if (stopOnDebt) return s;
        s = act(s, who, { type: "payDebt" });
      } else if (s.auction) s = act(s, s.auction.bidderId, { type: "passAuction" });
      else break;
    }
    return s;
  };
  const sgm = play({ p1: 1240, p2: 1860, p3: 2315, p4: 1095 }, false);
  v.game = room(sgm, sgm.activePlayerId);
  v.gameOther = room(
    sgm,
    sgm.playerOrder.find((x) => x !== sgm.activePlayerId),
  );
  const sdebt = play(midSpec.money, true);
  v.debt = room(sdebt, sdebt.activePlayerId);
  v.debtOther = room(sdebt, "p1");
  // Property panel: p1 in roll phase with all its estates (build/mortgage buttons).
  let sp = makeState(midSpec);
  sp.jailCards = {};
  v.property = room(sp, "p1");
  // Buy dialog: 0 -> 8? owned. 0 -> 3? own. Use p1 at 10 rolling 2+3 -> 15 anleger-west (free).
  let sb = makeState({ ...midSpec, positions: { ...midSpec.positions, p1: 10 } });
  sb.jailCards = {};
  sb = act(sb, "p1", { type: "rollDice" }, [2, 3]);
  v.buy = room(sb, "p1");
  // Auction: decline -> auction, view for the bidder.
  let sa = act(sb, "p1", { type: "declineProperty" });
  sa = act(sa, sa.auction.bidderId, { type: "bid", amount: 120 });
  v.auction = room(sa, sa.auction.bidderId);
  v.auctionYou = sa.auction.bidderId;
  // Trade dialog: p1 in roll phase (client opens dialog itself).
  v.trade = room(sp, "p1");
  // Trade offer: p1 proposes to p2, seen by p2.
  const st = act(sp, "p1", {
    type: "proposeTrade",
    partnerId: "p2",
    offer: { money: 150, squares: ["kranufer", "fischmarkt"], jailCards: 0 },
    request: { money: 0, squares: ["lotsenplatz", "anleger-nord"], jailCards: 0 },
  });
  v.offer = room(st, "p2");
  v.offerProposer = room(st, "p1");
  // Card: p1 from 0 rolls 3+4 -> 7 stadtanzeiger.
  let sc = makeState(midSpec);
  sc.jailCards = {};
  sc = act(sc, "p1", { type: "rollDice" }, [3, 4, 1, 2, 3, 4]);
  v.card = room(sc, "p1");
  // Game over: winner p3, others bankrupt.
  let sg = makeState({ ...midSpec, winners: ["p3"], bankrupt: ["p1", "p2", "p4"], active: "p3" });
  sg.jailCards = {};
  v.over = room(sg, "p1", { status: "finished" });
  // Walk pair: same game, one version later, p1 rolled 2+4 (0 -> 6) so the token moves.
  const w0 = makeState(midSpec);
  w0.jailCards = {};
  const w1 = act(w0, "p1", { type: "rollDice" }, [2, 4]);
  v.walkBefore = room(w0, "p1");
  v.walkAfter = room(w1, "p1", { version: 43 });
  // Room ended.
  v.ended = room(null, "p1", { status: "lobby", endReason: "stateUnsupported" });
  return v;
}
