import type { DeckDef } from "../cards/types.js";

// One card per effect type. Card squares are 2 and 10 of 16, so moves by +-8 are forbidden.
// "tk-teuer" is high enough to put a player into debt.
export const testbrettDecks: DeckDef[] = [
  {
    id: "testkarten",
    name: "Testkarten",
    cards: [
      { id: "tk-ziehen", effect: { type: "moveTo", squareId: "feld-5" } },
      { id: "tk-vor", effect: { type: "moveBy", steps: 3 } },
      { id: "tk-zurueck", effect: { type: "moveBy", steps: -3 } },
      { id: "tk-gewinn", effect: { type: "receive", amount: 100 } },
      { id: "tk-teuer", effect: { type: "pay", amount: 2000 } },
      { id: "tk-bau", effect: { type: "payPerBuilding", perHouse: 25, perHotel: 100 } },
      { id: "tk-haft", effect: { type: "goToJail" } },
      { id: "tk-freibrief", effect: { type: "jailFree" } },
      { id: "tk-spende", effect: { type: "payEachPlayer", amount: 20 } },
      { id: "tk-sammeln", effect: { type: "collectFromEachPlayer", amount: 25 } },
    ],
  },
];
