// German texts of the variant "Topf". Presentation only: the rule lives in the engine.
import type { BoardDefinition } from "@kapitalist/engine/board-data";
import { formatMoney } from "./money.js";

export const POT_OPTIONS: readonly { value: boolean; label: string }[] = [
  { value: false, label: "Aus" },
  { value: true, label: "An" },
];

export const potHint = (board: BoardDefinition | undefined): string => {
  const blankNames =
    board?.squares.filter((square) => square.kind === "blank").map((square) => square.name) ?? [];
  const lastName = blankNames.pop();
  const blankLabel = lastName
    ? ` (${blankNames.length > 0 ? `${blankNames.join(", ")} und ` : ""}${lastName})`
    : "";
  return `Steuern und Gefängnisgebühr gehen in den Topf. Wer auf einem Ruhefeld${blankLabel} landet, bekommt den ganzen Topf.`;
};

export const potSettingText = (pot: boolean): string => (pot ? "Topf: An" : "Topf: Aus");

/** "Topf: 1.250 K$", or null while the variant is off. */
export const potDisplayText = (pot: number | null): string | null =>
  pot === null ? null : `Topf: ${formatMoney(pot)}`;
