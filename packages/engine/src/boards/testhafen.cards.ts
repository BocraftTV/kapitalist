import type { DeckDef } from "../cards/types.js";

// Nearest-square cards only. Card squares are 7 and 15 of 16.
export const testhafenDecks: DeckDef[] = [
  {
    id: "hafenkarten",
    name: "Hafenkarten",
    cards: [
      { id: "th-anleger", effect: { type: "moveToNearest", kind: "ferry" } },
      { id: "th-werk", effect: { type: "moveToNearest", kind: "utility" } },
    ],
  },
];
