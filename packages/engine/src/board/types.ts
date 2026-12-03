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
  | { kind: "ferry"; id: string; name: string; price: number }
  | { kind: "utility"; id: string; name: string; price: number }
  | { kind: "tax"; id: string; name: string; amount: number }
  | { kind: "card"; id: string; name: string; deckId: string }
  | { kind: "blank"; id: string; name: string }
  | { kind: "jail"; id: string; name: string }
  | { kind: "goToJail"; id: string; name: string };

/** Squares that can be owned, bought, auctioned and mortgaged. */
export type OwnableSquare = Extract<Square, { kind: "property" | "ferry" | "utility" }>;
export function isOwnable(square: Square | undefined): square is OwnableSquare {
  return square?.kind === "property" || square?.kind === "ferry" || square?.kind === "utility";
}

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
