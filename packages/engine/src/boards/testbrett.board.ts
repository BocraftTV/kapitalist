import type { BoardDefinition, Square } from "../board/types.js";

// Test board. Rents are deliberately harsh (group 2 stays at most half the start money) so bot games end.
const squares: Square[] = [
  { kind: "start", id: "feld-0", name: "Start" },
  { kind: "property", id: "feld-1", name: "Feld 1", groupId: "gruppe-1", price: 100, rent: 4000 },
  { kind: "card", id: "feld-2", name: "Feld 2", deckId: "testkarten" },
  { kind: "property", id: "feld-3", name: "Feld 3", groupId: "gruppe-1", price: 100, rent: 4000 },
  { kind: "jail", id: "feld-4", name: "Gefängnis" },
  { kind: "property", id: "feld-5", name: "Feld 5", groupId: "gruppe-2", price: 120, rent: 750 },
  { kind: "blank", id: "feld-6", name: "Feld 6" },
  { kind: "property", id: "feld-7", name: "Feld 7", groupId: "gruppe-2", price: 120, rent: 750 },
  { kind: "blank", id: "feld-8", name: "Feld 8" },
  { kind: "property", id: "feld-9", name: "Feld 9", groupId: "gruppe-3", price: 140, rent: 4000 },
  { kind: "card", id: "feld-10", name: "Feld 10", deckId: "testkarten" },
  { kind: "property", id: "feld-11", name: "Feld 11", groupId: "gruppe-3", price: 140, rent: 4000 },
  { kind: "goToJail", id: "feld-12", name: "Geh ins Gefängnis" },
  { kind: "property", id: "feld-13", name: "Feld 13", groupId: "gruppe-4", price: 160, rent: 5000 },
  { kind: "blank", id: "feld-14", name: "Feld 14" },
  { kind: "property", id: "feld-15", name: "Feld 15", groupId: "gruppe-4", price: 160, rent: 5000 },
];

export const testbrett: BoardDefinition = {
  id: "testbrett",
  name: "Testbrett",
  squares,
  groups: [
    { id: "gruppe-1", name: "Gruppe 1" },
    { id: "gruppe-2", name: "Gruppe 2" },
    { id: "gruppe-3", name: "Gruppe 3" },
    { id: "gruppe-4", name: "Gruppe 4" },
  ],
  deckIds: ["testkarten"],
};
