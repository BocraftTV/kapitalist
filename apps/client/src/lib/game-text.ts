// German texts of the game screen. Formatting only: every number comes from the view.
import type { BoardDefinition } from "@kapitalist/engine/board-data";
import type { GameViewMessage } from "@kapitalist/shared";

export function squareName(board: BoardDefinition, index: number): string {
  return board.squares[index]?.name ?? `Feld ${index}`;
}

/** "Anna würfelt 3 + 4 = 7: Feld 3 → Feld 10". Without a board the squares read "Feld <n>". */
export function rollText(
  lastRoll: NonNullable<GameViewMessage["lastRoll"]>,
  playerName: string,
  board?: BoardDefinition,
): string {
  const name = (i: number) => (board ? squareName(board, i) : `Feld ${i}`);
  const [a, b] = lastRoll.dice;
  return `${playerName} würfelt ${a} + ${b} = ${lastRoll.total}: ${name(lastRoll.from)} → ${name(lastRoll.to)}`;
}

export function turnText(playerName: string, mine: boolean): string {
  return mine ? "Du bist am Zug" : `${playerName} ist am Zug`;
}

/** The end banner for the winners (names already resolved). */
export function winnersText(names: string[]): string {
  if (names.length === 0) return "Die Partie ist beendet.";
  if (names.length === 1) return `${names[0]} gewinnt die Partie.`;
  return `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]} gewinnen die Partie.`;
}
