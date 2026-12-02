export type Square =
  | { kind: "start"; id: string; name: string }
  | { kind: "property"; id: string; name: string; groupId: string }
  | { kind: "card"; id: string; name: string; deckId: string }
  | { kind: "blank"; id: string; name: string };

export interface GroupDef {
  id: string;
  name: string;
}

/** Pure board data. No prices or rents: those rules are still open. */
export interface BoardDefinition {
  id: string;
  name: string;
  squares: Square[];
  groups: GroupDef[];
  deckIds: string[];
}
