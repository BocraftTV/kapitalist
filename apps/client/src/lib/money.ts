/** Formats an integer amount as "1.500 K$" with dot grouping (deterministic, no Intl). */
export function formatMoney(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const digits = String(Math.abs(amount));
  const grouped = digits.replace(/\B(?=(\d{3})+$)/g, ".");
  return `${sign}${grouped} K$`;
}
