/** Card effects (docs/rules.md section 7). `moveBy` steps may be negative. */
export type CardEffect =
  | { type: "moveTo"; squareId: string }
  | { type: "moveBy"; steps: number }
  | { type: "moveToNearest"; kind: "ferry" | "utility" }
  | { type: "receive"; amount: number }
  | { type: "pay"; amount: number }
  | { type: "payPerBuilding"; perHouse: number; perHotel: number }
  | { type: "goToJail" }
  | { type: "jailFree" }
  | { type: "payEachPlayer"; amount: number }
  | { type: "collectFromEachPlayer"; amount: number };

export interface CardDef {
  id: string;
  effect: CardEffect;
}

export interface DeckDef {
  id: string;
  name: string;
  cards: CardDef[];
}
