// Display of player colors; the colors themselves live in `styles/colors.css` only.
export interface SeatRef {
  id: string;
  seat: number;
}

/** CSS color of a player: the variable of the seat. Unknown players fall back to seat 0. */
export function seatColor(playerId: string, players: SeatRef[]): string {
  const player = players.find((p) => p.id === playerId);
  return `var(--player-${player ? player.seat : 0})`;
}
