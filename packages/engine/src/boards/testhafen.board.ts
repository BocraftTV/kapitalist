import type { BoardDefinition, Square } from "../board/types.js";

// Test board for ferries, utilities, taxes and nearest-square cards (16 squares, one street group).
const squares: Square[] = [
  { kind: "start", id: "start", name: "Start" },
  {
    kind: "property",
    id: "feld-1",
    name: "Feld 1",
    groupId: "gruppe-a",
    price: 100,
    rent: 10,
    buildRents: [50, 150, 450, 620, 750],
  },
  { kind: "ferry", id: "anleger-2", name: "Anleger 2", price: 200 },
  { kind: "tax", id: "steuer-3", name: "Steuer 3", amount: 100 },
  { kind: "jail", id: "gefaengnis", name: "Gefängnis" },
  { kind: "ferry", id: "anleger-5", name: "Anleger 5", price: 200 },
  { kind: "utility", id: "werk-6", name: "Werk 6", price: 150 },
  { kind: "card", id: "karte-7", name: "Karte 7", deckId: "hafenkarten" },
  { kind: "ferry", id: "anleger-8", name: "Anleger 8", price: 200 },
  { kind: "blank", id: "ruhe-9", name: "Ruhefeld" },
  { kind: "utility", id: "werk-10", name: "Werk 10", price: 150 },
  { kind: "tax", id: "steuer-11", name: "Steuer 11", amount: 3000 },
  { kind: "goToJail", id: "festnahme", name: "Geh ins Gefängnis" },
  { kind: "ferry", id: "anleger-13", name: "Anleger 13", price: 200 },
  {
    kind: "property",
    id: "feld-14",
    name: "Feld 14",
    groupId: "gruppe-a",
    price: 120,
    rent: 12,
    buildRents: [60, 180, 540, 745, 900],
  },
  { kind: "card", id: "karte-15", name: "Karte 15", deckId: "hafenkarten" },
];

export const testhafen: BoardDefinition = {
  id: "testhafen",
  name: "Testhafen",
  squares,
  groups: [{ id: "gruppe-a", name: "Gruppe A", houseCost: 50 }],
  deckIds: ["hafenkarten"],
};
