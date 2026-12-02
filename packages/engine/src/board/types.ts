export type Square =
  | { kind: "start"; id: string; name: string }
  | { kind: "property"; id: string; name: string; groupId: string; price: number; rent: number }
  | { kind: "card"; id: string; name: string; deckId: string }
  | { kind: "blank"; id: string; name: string }
  | { kind: "jail"; id: string; name: string }
  | { kind: "goToJail"; id: string; name: string };

export interface GroupDef {
  id: string;
  name: string;
}

/** Pure board data: squares with prices and base rents, groups and deck ids. */
export interface BoardDefinition {
  id: string;
  name: string;
  squares: Square[];
  groups: GroupDef[];
  deckIds: string[];
}
