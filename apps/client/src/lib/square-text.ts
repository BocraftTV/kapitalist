// German texts for ferries, utilities and tax squares. Formatting only: all numbers come from the view or board data.
import { formatMoney } from "./money.js";

export function ferryRentText(rents: number[]): string {
  return `Miete ${rents.map(formatMoney).join(" / ")} (bei 1 bis ${rents.length} Anlegern)`;
}

export function utilityRentText(multipliers: number[]): string {
  const parts = multipliers.map((m, i) =>
    i === 0 ? `Augensumme × ${m}` : `mit ${i + 1} Werken × ${m}`,
  );
  return `Miete: ${parts.join(", ")}`;
}

export function utilityFactorText(factor: number): string {
  return factor === 0 ? "keine Miete" : `Miete: Augensumme × ${factor}`;
}

export function taxText(amount: number): string {
  return `Steuer ${formatMoney(amount)}`;
}
