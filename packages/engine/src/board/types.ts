/** Rent per building level 1..5 (levels 1-4 houses, level 5 hotel). */
export type BuildRents = readonly [number, number, number, number, number];

export type Square =
  | { kind: "start"; id: string; name: string }
  | {
      kind: "property";
      id: string;
      name: string;
      groupId: string;
      price: number;
      rent: number;
      buildRents: BuildRents;
    }
  | { kind: "card"; id: string; name: string; deckId: string }
  | { kind: "blank"; id: string; name: string }
  | { kind: "jail"; id: string; name: string }
  | { kind: "goToJail"; id: string; name: string };

export interface GroupDef {
  id: string;
  name: string;
  /** Cost of one building level on every square of the group, in K$. */
  houseCost: number;
}

/** Pure board data: squares with prices and base rents, groups and deck ids. */
export interface BoardDefinition {
  id: string;
  name: string;
  squares: Square[];
  groups: GroupDef[];
  deckIds: string[];
}
