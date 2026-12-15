// German texts of the variant "Topf". Presentation only: the rule lives in the engine.
import { formatMoney } from "./money.js";

export const POT_OPTIONS: readonly { value: boolean; label: string }[] = [
  { value: false, label: "Aus" },
  { value: true, label: "An" },
];

export const potHint =
  "Steuern und Gefängnisgebühr gehen in den Topf. Wer auf einem Ruhefeld (Stadtpark) landet, bekommt den ganzen Topf.";

export const potSettingText = (pot: boolean): string => (pot ? "Topf: An" : "Topf: Aus");

/** "Topf: 1.250 K$", or null while the variant is off. */
export const potDisplayText = (pot: number | null): string | null =>
  pot === null ? null : `Topf: ${formatMoney(pot)}`;
