import { describe, expect, it } from "vitest";
import { actorOf } from "./actor.js";
import { defaultRules, getBoard, viewFor } from "./index.js";
import { getDecks } from "./boards/index.js";
import { isOwnable } from "./board/types.js";
import { HOTEL_LEVEL, HOTEL_SUPPLY, HOUSE_SUPPLY } from "./rules/constants.js";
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
  const ownableIds = new Set(board.squares.filter((s) => isOwnable(s)).map((s) => s.id));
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
    expect(ownableIds.has(squareId)).toBe(true);
    expect(after.playerOrder).toContain(owner);
    expect(gone.has(owner)).toBe(false);
  }
  for (const [id, attempts] of Object.entries(after.jail)) {
    expect(attempts).toBeGreaterThanOrEqual(0);
    expect(attempts).toBeLessThanOrEqual(2);
    expect(gone.has(id)).toBe(false);
  }
  // Buildings, mortgages, supply.
  const mortgaged = new Set(after.mortgaged);
  let houses = 0;
  let hotels = 0;
  for (const [squareId, level] of Object.entries(after.buildings)) {
    expect(level).toBeGreaterThanOrEqual(1);
    expect(level).toBeLessThanOrEqual(HOTEL_LEVEL);
    if (level >= HOTEL_LEVEL) hotels += 1;
    else houses += level;
    const owner = after.owners[squareId];
    expect(owner).toBeDefined();
    const sq = board.squares.find((s) => s.id === squareId)!;
    expect(sq.kind).toBe("property");
    if (sq.kind === "property") {
      const group = board.squares.filter((s) => s.kind === "property" && s.groupId === sq.groupId);
      for (const g of group) {
        expect(after.owners[g.id]).toBe(owner);
        expect(mortgaged.has(g.id)).toBe(false);
      }
    }
  }
  expect(houses).toBeLessThanOrEqual(HOUSE_SUPPLY);
  expect(hotels).toBeLessThanOrEqual(HOTEL_SUPPLY);
  const supply = viewFor(after, after.playerOrder[0]!).supply;
  expect(supply).toEqual({ houses: HOUSE_SUPPLY - houses, hotels: HOTEL_SUPPLY - hotels });
  for (const id of after.mortgaged) expect(after.owners[id]).toBeDefined();
  for (const id of after.interestDue) expect(mortgaged.has(id)).toBe(true);
  // Known engine gap: a game ended by removePlayer or a host skip leaves the phase "auction"/"debt"
  // behind with nothing open, so the phase checks only apply while the game runs.
  const resumesDebt = after.turnPhase === "trade" && after.trade?.resumePhase === "debt";
  expect(after.debts.length > 0).toBe(after.turnPhase === "debt" || resumesDebt);
  expect(after.trade !== null).toBe(after.turnPhase === "trade");
  if (!running) expect(after.trade).toBeNull();
  expect(after.auction !== null).toBe(after.turnPhase === "auction");
  for (const sq of after.auctionQueue) {
    const def = board.squares[sq]!;
    expect(isOwnable(def)).toBe(true);
    expect(after.owners[def.id]).toBeUndefined();
  }
  for (const deck of getDecks(boardId) ?? []) {
    const held = Object.values(after.jailCards)
      .flat()
      .filter((c) => deck.cards.some((d) => d.id === c)).length;
    const total =
      held +
      (after.secret.decks[deck.id]?.length ?? 0) +
      (after.secret.discards[deck.id]?.length ?? 0);
    expect(total).toBe(deck.cards.length);
  }
  expect(after.log.length).toBeLessThanOrEqual(30);
  for (let i = 1; i < after.log.length; i++)
    expect(after.log[i]!.seq).toBeGreaterThan(after.log[i - 1]!.seq);

  if (running) {
    expect(gone.has(after.activePlayerId)).toBe(false);
    const actor = actorOf(after);
    expect(gone.has(actor)).toBe(false);
    const a = viewFor(after, actor).allowed;
    expect(Object.values(a).some((v) => (Array.isArray(v) ? v.length > 0 : Boolean(v)))).toBe(true);
  }

  const bankruptEvent = events.some((e) => e.type === "bankrupt");
  const activeBankrupt = events.some(
    (e) => e.type === "bankrupt" && e.playerId === before.activePlayerId,
  );
  const delta = after.turn - before.turn;
  switch (action.type) {
    case "endTurn":
      expect(delta).toBe(1);
      break;
    case "skipTurn":
      // In a debt or auction the host skip only bankrupts the debtor or passes the bidder.
      if (before.turnPhase === "trade") expect(delta).toBe(0);
      else if (before.turnPhase === "debt" || before.turnPhase === "auction")
        expect([0, 1]).toContain(delta);
      else expect(delta).toBe(1);
      break;
    case "rollDice":
      // Only the active player's own bankruptcy ends the turn (a card can bankrupt someone else).
      if (activeBankrupt && running) expect(delta).toBe(1);
      else expect(delta).toBe(0);
      break;
    case "buyProperty":
    case "declineProperty":
    case "payJailFee":
      expect(delta).toBe(0);
      break;
    case "bid":
    case "passAuction":
    case "useJailCard":
    case "payDebt":
    case "sellBuilding":
    case "mortgage":
    case "build":
    case "redeem":
      expect(delta).toBe(0);
      break;
    case "proposeTrade":
    case "acceptTrade":
    case "declineTrade":
    case "withdrawTrade":
      expect(delta).toBe(0);
      break;
    case "declareBankruptcy":
      expect([0, 1]).toContain(delta);
      break;
    case "removePlayer":
      if (running) expect(delta).toBe(before.activePlayerId === action.playerId ? 1 : 0);
      break;
  }

  if (action.type === "acceptTrade" && events.some((e) => e.type === "tradeAccepted")) {
    const t = before.trade!;
    for (const id of t.offer.squares) expect(after.owners[id]).toBe(t.toId);
    for (const id of t.request.squares) expect(after.owners[id]).toBe(t.fromId);
    expect(after.turnPhase).toBe(t.resumePhase === "debt" ? "debt" : t.resumePhase);
  }

  // Money conservation.
  let expected = 0;
  for (const e of events as GameEvent[]) {
    if (e.type === "passedStart") expected += e.amount;
    else if (e.type === "propertyBought") expected -= e.price;
    else if (e.type === "jailFeePaid") expected -= e.amount;
    else if (e.type === "buildingBought") expected -= e.cost;
    else if (e.type === "buildingSold") {
      // Buildings sold by a bankruptcy are already part of `bankrupt.buildingSale`.
      if (!bankruptEvent) expected += e.refund;
    } else if (e.type === "mortgageTaken") expected += e.amount;
    else if (e.type === "mortgageRedeemed") expected -= e.amount;
    else if (e.type === "mortgageInterestPaid") expected -= e.amount;
    else if (e.type === "auctionWon") expected -= e.amount;
    else if (e.type === "cardReceived") expected += e.amount;
    else if (e.type === "cardPaid") {
      if (e.creditorId === null) expected -= e.amount;
    } else if (e.type === "taxPaid") expected -= e.amount;
    else if (e.type === "potWon") expected += e.amount;
    else if (e.type === "debtPaid")
      for (const c of e.creditors) if (c.playerId === null) expected -= c.amount;
    if (e.type === "bankrupt") expected += e.buildingSale - e.toBank;
    else if (e.type === "playerRemoved") expected -= before.money[e.playerId]!;
  }
  expect(sum(after.money) - sum(before.money)).toBe(expected);

  // Pot balance.
  let potDelta = 0;
  for (const e of events as GameEvent[]) {
    if (e.type === "taxPaid" || e.type === "jailFeePaid") {
      if (e.toPot) potDelta += e.amount;
    } else if (e.type === "debtPaid") {
      if (e.toPot) for (const c of e.creditors) if (c.playerId === null) potDelta += c.amount;
    } else if (e.type === "potWon") potDelta -= e.amount;
    if (!after.rules.pot) {
      expect(e.type).not.toBe("potWon");
      if (e.type === "taxPaid" || e.type === "jailFeePaid" || e.type === "debtPaid")
        expect(e.toPot).toBe(false);
    }
  }
  expect(after.pot - before.pot).toBe(potDelta);
  expect(Number.isInteger(after.pot)).toBe(true);
  expect(after.pot).toBeGreaterThanOrEqual(0);
  if (!after.rules.pot) expect(after.pot).toBe(0);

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
      if (e.type === "jailFeePaid") {
        seen.add(`jailFeePaid:${e.forced}`);
        if (e.toPot) seen.add("jailFeePaid:pot");
      } else if (e.type === "taxPaid") {
        seen.add("taxPaid");
        if (e.toPot) seen.add("taxPaid:pot");
      } else if (e.type === "sentToJail") seen.add(`sentToJail:${e.reason}`);
      else if (e.type === "auctionStarted") seen.add(`auctionStarted:${e.reason}`);
      else seen.add(e.type);
      if (e.type === "tradeProposed" || e.type === "tradeAccepted") {
        const sides = [e.offer, e.request];
        if (sides.some((side) => side.money > 0)) seen.add("trade:money");
        if (sides.some((side) => side.jailCards > 0)) seen.add("trade:jailCard");
        if (sides.some((side) => side.squares.some((id) => s.before.mortgaged.includes(id))))
          seen.add("trade:mortgaged");
      }
      if (e.type === "tradeAccepted" && s.before.trade?.resumePhase === "debt")
        seen.add("tradeAccepted:debt");
      if (e.type === "ferryRent" && e.multiplier > 1) seen.add("ferryRent:card");
      if (e.type === "debtStarted" && e.playerId !== s.before.activePlayerId)
        seen.add("debtStartedOther");
    }
}

describe("bot games on testbrett", () => {
  for (const players of [2, 3, 4, 5, 6])
    for (const hostRate of [0, 0.05])
      for (const pot of [false, true])
        it(`ends with one winner: ${players} players, hostRate ${hostRate}, pot ${pot}`, () => {
          for (let seed = 1; seed <= (pot ? 10 : 20); seed++) {
            const opts = {
              seed,
              boardId: "testbrett",
              players,
              hostRate,
              rules: { ...defaultRules, pot },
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
});

describe("bot games on lindenhafen", () => {
  for (const players of [2, 3, 4, 5, 6])
    it(`keeps invariants with the pot: ${players} players`, () => {
      for (let seed = 1; seed <= 5; seed++) {
        const opts = {
          seed,
          boardId: "lindenhafen",
          players,
          rules: { pot: true },
          maxTurns: 600,
          maxActions: 15000,
        };
        const { steps } = run(opts);
        record(steps);
      }
    }, 300_000);
  for (const players of [2, 3, 4, 5, 6])
    it(`keeps invariants: ${players} players`, () => {
      let ended = 0;
      for (let seed = 1; seed <= 10; seed++) {
        const opts = {
          seed,
          boardId: "lindenhafen",
          players,
          rules: defaultRules,
          maxTurns: 2000,
          maxActions: 40000,
        };
        const { final, steps } = run(opts);
        record(steps);
        if (final.winnerIds.length === 1) ended++;
        expect(playRandomGame(opts).final).toEqual(final);
      }
      console.warn(`lindenhafen ${players} players: ${ended}/10 ended`);
      if (players <= 4) expect(ended).toBe(10);
    }, 300_000);
});

describe("bot games on testhafen", () => {
  for (const players of [2, 3, 4])
    for (const pot of [false, true])
      it(`keeps invariants: ${players} players, pot ${pot}`, () => {
        for (let seed = 1; seed <= 5; seed++) {
          const opts = {
            seed,
            boardId: "testhafen",
            players,
            rules: { pot },
            maxTurns: 300,
            maxActions: 5000,
          };
          const { final, steps } = run(opts);
          record(steps);
          expect(playRandomGame(opts).final).toEqual(final);
        }
      }, 120_000);
});

describe("randomized trade invariant trials", () => {
  for (const boardId of ["testbrett", "testhafen", "lindenhafen"])
    for (const players of [2, 3, 4, 5, 6])
      for (const pot of [false, true])
        it(`${boardId}: ${players} players, pot ${pot}`, () => {
          for (let seed = 1; seed <= 12; seed++) {
            const opts = {
              seed,
              boardId,
              players,
              rules: { ...defaultRules, pot },
              hostRate: 0.05,
              tradeRate: 0.3,
              withdrawRate: 0.25,
              maxTurns: 80,
              maxActions: 5000,
            };
            const { steps } = run(opts);
            record(steps);
          }
        }, 120_000);
});

describe("coverage", () => {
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
      "buildingBought",
      "buildingSold",
      "mortgageTaken",
      "mortgageRedeemed",
      "mortgageInterestPaid",
      "debtStarted",
      "debtPaid",
      "cardDrawn",
      "deckShuffled",
      "auctionWon",
      "auctionEnded",
      "jailCardUsed",
      "sentToJail:card",
      "auctionStarted:bankruptcy",
      "debtStartedOther",
      "taxPaid",
      "taxPaid:pot",
      "jailFeePaid:pot",
      "potWon",
      "ferryRent",
      "utilityRent",
      "utilityDiceRolled",
      "ferryRent:card",
      "tradeProposed",
      "tradeAccepted",
      "tradeDeclined",
      "tradeWithdrawn",
      "trade:money",
      "trade:jailCard",
      "trade:mortgaged",
      "tradeAccepted:debt",
    ])
      expect(seen.has(key), key).toBe(true);
  });
});
