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
  const head = `${playerName} würfelt ${a} + ${b} = ${lastRoll.total}`;
  if (lastRoll.from === lastRoll.to) return `${head}: zieht nicht`;
  return `${head}: ${name(lastRoll.from)} → ${name(lastRoll.to)}`;
}

export function turnText(playerName: string, mine: boolean): string {
  return mine ? "Du bist am Zug" : `${playerName} ist am Zug`;
}

/** Status bar text once the game is over. */
export function finishedText(): string {
  return "Spiel beendet";
}

/** The end banner for the winners (names already resolved). */
export function winnersText(names: string[]): string {
  if (names.length === 0) return "Die Partie ist beendet.";
  if (names.length === 1) return `${names[0]} gewinnt die Partie.`;
  return `${names.slice(0, -1).join(", ")} und ${names[names.length - 1]} gewinnen die Partie.`;
}

/** Shown to everyone but the player who holds the purchase offer. */
export function offerText(playerName: string, squareName: string, mine: boolean): string {
  return mine
    ? `Du entscheidest: ${squareName} kaufen?`
    : `${playerName} entscheidet: ${squareName} kaufen?`;
}

/** Shown to a bankrupt viewer. */
export function spectatorText(): string {
  return "Du bist bankrott und schaust zu.";
}

/** Jail hint for the viewer, with the failed attempts from the view. */
export function jailNotice(attempts: number): string {
  if (attempts === 0) return "Du bist im Gefängnis.";
  return `Du bist im Gefängnis (${attempts} ${attempts === 1 ? "Fehlversuch" : "Fehlversuche"}).`;
}
