import type { BoardDefinition, Square } from "../board/types.js";

// Placeholder board: the real theme, square names and count are open (see docs/rules.md).
const squares: Square[] = [
  { kind: "start", id: "feld-0", name: "Start" },
  { kind: "property", id: "feld-1", name: "Feld 1", groupId: "gruppe-1" },
  { kind: "card", id: "feld-2", name: "Feld 2", deckId: "testkarten" },
  { kind: "property", id: "feld-3", name: "Feld 3", groupId: "gruppe-1" },
  { kind: "blank", id: "feld-4", name: "Feld 4" },
  { kind: "property", id: "feld-5", name: "Feld 5", groupId: "gruppe-2" },
  { kind: "blank", id: "feld-6", name: "Feld 6" },
  { kind: "property", id: "feld-7", name: "Feld 7", groupId: "gruppe-2" },
  { kind: "blank", id: "feld-8", name: "Feld 8" },
  { kind: "property", id: "feld-9", name: "Feld 9", groupId: "gruppe-3" },
  { kind: "card", id: "feld-10", name: "Feld 10", deckId: "testkarten" },
  { kind: "property", id: "feld-11", name: "Feld 11", groupId: "gruppe-3" },
  { kind: "blank", id: "feld-12", name: "Feld 12" },
  { kind: "property", id: "feld-13", name: "Feld 13", groupId: "gruppe-4" },
  { kind: "blank", id: "feld-14", name: "Feld 14" },
  { kind: "property", id: "feld-15", name: "Feld 15", groupId: "gruppe-4" },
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
