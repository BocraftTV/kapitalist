import type { DeckDef } from "../cards/types.js";

// Effects only; the German card texts are separate display data on the board-data side.
export const lindenhafenDecks: DeckDef[] = [
  {
    id: "stadtanzeiger",
    name: "Stadtanzeiger",
    cards: [
      { id: "sa-hafenfest", effect: { type: "moveTo", squareId: "start" } },
      { id: "sa-messe", effect: { type: "moveTo", squareId: "hallenring" } },
      { id: "sa-empfang", effect: { type: "moveTo", squareId: "palais-am-teich" } },
      { id: "sa-faehrfahrt", effect: { type: "moveToNearest", kind: "ferry" } },
      { id: "sa-vorlesung", effect: { type: "moveTo", squareId: "hoersaalgasse" } },
      { id: "sa-seilbahn", effect: { type: "moveTo", squareId: "seilbahnweg" } },
      { id: "sa-umleitung", effect: { type: "moveBy", steps: -4 } },
      { id: "sa-hafenrundfahrt", effect: { type: "moveToNearest", kind: "ferry" } },
      { id: "sa-verwechslung", effect: { type: "goToJail" } },
      { id: "sa-leserpreis", effect: { type: "receive", amount: 100 } },
      { id: "sa-stromausfall", effect: { type: "moveToNearest", kind: "utility" } },
      { id: "sa-strassenreinigung", effect: { type: "pay", amount: 40 } },
      { id: "sa-fassaden", effect: { type: "payPerBuilding", perHouse: 25, perHotel: 100 } },
      { id: "sa-stadtfest", effect: { type: "payEachPlayer", amount: 20 } },
      { id: "sa-flohmarkt", effect: { type: "collectFromEachPlayer", amount: 25 } },
      { id: "sa-freibrief", effect: { type: "jailFree" } },
    ],
  },
  {
    id: "fundbuero",
    name: "Fundbüro",
    cards: [
      { id: "fb-geldboerse", effect: { type: "receive", amount: 60 } },
      { id: "fb-finderlohn", effect: { type: "receive", amount: 150 } },
      { id: "fb-regenschirm", effect: { type: "receive", amount: 20 } },
      { id: "fb-erbstueck", effect: { type: "receive", amount: 200 } },
      { id: "fb-aufbewahrung", effect: { type: "pay", amount: 30 } },
      { id: "fb-fahrrad", effect: { type: "pay", amount: 80 } },
      { id: "fb-brille", effect: { type: "pay", amount: 50 } },
      { id: "fb-handwerker", effect: { type: "payPerBuilding", perHouse: 20, perHotel: 80 } },
      { id: "fb-schluessel", effect: { type: "moveTo", squareId: "kranufer" } },
      { id: "fb-akte", effect: { type: "moveTo", squareId: "kontorhaus" } },
      { id: "fb-stadtplan", effect: { type: "moveBy", steps: 2 } },
      { id: "fb-irrweg", effect: { type: "moveBy", steps: -2 } },
      { id: "fb-ausweis", effect: { type: "goToJail" } },
      { id: "fb-schluesselbund", effect: { type: "collectFromEachPlayer", amount: 10 } },
      { id: "fb-entschaedigung", effect: { type: "payEachPlayer", amount: 15 } },
      { id: "fb-freibrief", effect: { type: "jailFree" } },
    ],
  },
];
