/** Data only; effects are not executed yet. */
export type CardEffect = { type: "moveTo"; squareId: string } | { type: "moveBy"; steps: number };

export interface CardDef {
  id: string;
  effect: CardEffect;
}

export interface DeckDef {
  id: string;
  name: string;
  cards: CardDef[];
}
