import { describe, expect, it } from "vitest";
import {
  applyAction,
  applyHostAction,
  createGame,
  createSeededRng,
  getBoard,
  defaultRules,
  viewFor,
} from "@kapitalist/engine";
import type { Action, GameEvent, GameState, HostAction, RuleConfig, Rng } from "@kapitalist/engine";
import { createDiceRng, makeState, playRandomGame } from "@kapitalist/engine/testing";
import type { StateSpec } from "@kapitalist/engine/testing";
import { gameViewSchema } from "./view.js";

const EVENT_TYPES: Record<GameEvent["type"], true> = {
  gameStarted: true,
  turnStarted: true,
  diceRolled: true,
  passedStart: true,
  propertyOffered: true,
  propertyBought: true,
  propertyDeclined: true,
  offerLapsed: true,
  rentPaid: true,
  sentToJail: true,
  jailFeePaid: true,
  jailEscaped: true,
  jailRollFailed: true,
  bankrupt: true,
  buildingBought: true,
  buildingSold: true,
  mortgageTaken: true,
  mortgageRedeemed: true,
  mortgageInterestPaid: true,
  mortgageInterestDeferred: true,
  taxPaid: true,
  ferryRent: true,
  utilityRent: true,
  utilityDiceRolled: true,
  rentWaived: true,
  debtStarted: true,
  debtPaid: true,
  cardDrawn: true,
  deckShuffled: true,
  cardReceived: true,
  cardPaid: true,
  jailCardKept: true,
  jailCardUsed: true,
  auctionStarted: true,
  bidPlaced: true,
  auctionPassed: true,
  auctionWon: true,
  auctionEnded: true,
  tradeProposed: true,
  tradeAccepted: true,
  tradeDeclined: true,
  tradeWithdrawn: true,
  tradeLapsed: true,
  turnEnded: true,
  turnSkipped: true,
  playerRemoved: true,
  gameEnded: true,
  potWon: true,
};

const seen = new Set<string>();

function parseAll(state: GameState, context: string, events: GameEvent[]): void {
  const types = events.map((e) => e.type).join(",");
  for (const id of state.playerOrder) {
    const parsed = gameViewSchema.safeParse(JSON.parse(JSON.stringify(viewFor(state, id))));
    if (!parsed.success) {
      const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new Error(`view for ${id} invalid at ${context} events [${types}]: ${issues}`);
    }
    // Count an event type only once it has actually been parsed as part of a view's log.
    for (const entry of parsed.data.log) seen.add(entry.event.type);
  }
}

function bots(
  boardId: string,
  players: number,
  seed: number,
  maxActions: number,
  hostRate = 0,
  rules: Partial<RuleConfig> = {},
) {
  const { steps } = playRandomGame({ seed, boardId, players, maxActions, hostRate, rules });
  steps.forEach((step, i) => {
    const kind = step.host ? "host " : "";
    parseAll(
      step.after,
      `board ${boardId} seed ${seed} players ${players} step ${i} ${kind}action ${step.action.type}`,
      step.events,
    );
  });
  return steps.length;
}

describe("wire schema over bot games", () => {
  it("2 players", () => void bots("lindenhafen", 2, 11, 2000));
  it("3 players", () => void bots("lindenhafen", 3, 22, 2000));
  it("4 players with host actions", () => void bots("lindenhafen", 4, 33, 2000, 0.03));
  it("6 players", () => void bots("lindenhafen", 6, 44, 2000));
  it("3 players with the pot variant", () =>
    void bots("lindenhafen", 3, 66, 2000, 0, { pot: true }));
});

// Directed scenarios for events the bot games do not produce.
const noDice = createDiceRng([]);

function act(state: GameState, label: string, playerId: string, action: Action, rng: Rng = noDice) {
  const r = applyAction(state, playerId, action, rng);
  if (!r.ok) throw new Error(`${label}: ${action.type} rejected with ${r.code}`);
  parseAll(r.state, `scenario ${label} action ${action.type}`, r.events);
  return r.state;
}

function hostAct(state: GameState, label: string, action: HostAction, rng: Rng = noDice) {
  const r = applyHostAction(state, action, rng);
  if (!r.ok) throw new Error(`${label}: ${action.type} rejected with ${r.code}`);
  parseAll(r.state, `scenario ${label} host action ${action.type}`, r.events);
  return r.state;
}

const emptySide = { money: 0, squares: [], jailCards: 0 };
const proposal = (): Action => ({
  type: "proposeTrade",
  partnerId: "p2",
  offer: { money: 5, squares: [], jailCards: 0 },
  request: emptySide,
});
const spec: StateSpec = { owners: { "feld-3": "p1", "feld-5": "p1" } };

describe("wire schema over directed scenarios", () => {
  it("gameStarted from createGame", () => {
    const r = createGame({
      board: getBoard("lindenhafen")!,
      rules: defaultRules,
      playerIds: ["p1", "p2", "p3"],
      rng: createSeededRng(5),
    });
    if (!r.ok) throw new Error(r.code);
    parseAll(r.state, "scenario createGame", r.events);
  });

  it("offerLapsed and turnSkipped: host skips an open purchase offer", () => {
    const s = makeState({ ...spec, turnPhase: "buy", positions: { p1: 7 } });
    hostAct(s, "skip offer", { type: "skipTurn", turn: 1 });
  });

  it("tradeWithdrawn: proposer withdraws", () => {
    const open = act(makeState(spec), "withdraw", "p1", proposal());
    act(open, "withdraw", "p1", { type: "withdrawTrade" });
  });

  it("tradeLapsed: host skips an open offer, host removes a party", () => {
    const open = act(makeState(spec), "lapse", "p1", proposal());
    hostAct(open, "lapse skipped", { type: "skipTurn", turn: 1 });
    hostAct(open, "lapse removed", { type: "removePlayer", playerId: "p2" });
  });

  it("mortgageInterestDeferred: bankruptcy to a creditor without cash for the interest", () => {
    // p1 could still raise 60 K$ by mortgaging feld-7, so the 40 K$ rent debt is a legal debt phase.
    const s = makeState({
      owners: { "feld-3": "p1", "feld-5": "p1", "feld-7": "p1" },
      turnPhase: "debt",
      money: { p1: 0, p2: 0 },
      mortgaged: ["feld-3", "feld-5"],
      debts: [{ debtorId: "p1", creditors: [{ playerId: "p2", amount: 40 }], reason: "rent" }],
      resume: { type: "phase", phase: "end" },
    });
    hostAct(s, "deferred interest", { type: "skipTurn", turn: 1 });
  });

  it("bankrupt with one player creditor and a bank share: properties are auctioned", () => {
    const s = makeState({
      players: ["p1", "p2", "p3", "p4"],
      removed: ["p3"],
      owners: { "feld-1": "p1" },
      turnPhase: "debt",
      money: { p1: 10 },
      debts: [
        {
          debtorId: "p1",
          creditors: [
            { playerId: "p2", amount: 100 },
            { playerId: "p3", amount: 100 },
          ],
          reason: "card",
        },
      ],
      resume: { type: "phase", phase: "end" },
    });
    hostAct(s, "bank-share bankruptcy", { type: "skipTurn", turn: 1 });
  });

  it("potWon: landing on a blank square pays out the pot", () => {
    const s = makeState({ boardId: "testhafen", rules: { pot: true }, pot: 120 });
    act(s, "pot payout", "p1", { type: "rollDice" }, createDiceRng([4, 5]));
  });

  it("debtPaid with toPot: paying a tax debt with the variant", () => {
    const s = makeState({
      boardId: "testhafen",
      rules: { pot: true },
      turnPhase: "debt",
      money: { p1: 100 },
      debts: [{ debtorId: "p1", creditors: [{ playerId: null, amount: 100 }], reason: "tax" }],
      resume: { type: "phase", phase: "end" },
    });
    act(s, "tax debt", "p1", { type: "payDebt" });
  });

  it("deckShuffled: drawing from an empty pile reshuffles the discards", () => {
    const base = makeState({ turnPhase: "roll" });
    const s: GameState = {
      ...base,
      secret: {
        decks: { testkarten: [] },
        discards: {
          testkarten: [
            "tk-ziehen",
            "tk-vor",
            "tk-zurueck",
            "tk-gewinn",
            "tk-teuer",
            "tk-bau",
            "tk-haft",
            "tk-freibrief",
            "tk-spende",
            "tk-sammeln",
          ],
        },
      },
    };
    const shuffler = createSeededRng(7);
    const rng: Rng = { int: (n) => (n === 6 ? 0 : shuffler.int(n)) };
    act(s, "reshuffle", "p1", { type: "rollDice" }, rng);
  });
});

// Relies on the tests above having run in this file (full `vitest run`, no `-t` filter).
describe("coverage", () => {
  it("sees every event type", () => {
    const missing = Object.keys(EVENT_TYPES).filter((t) => !seen.has(t));
    expect(missing).toEqual([]);
  });
});
