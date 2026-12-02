// Pip layout of a die face. Cells of a 3x3 grid, numbered 0..8 row by row.
const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** Grid cells (0..8) that carry a pip for a face; empty for anything but 1 to 6. */
export function pips(face: number): number[] {
  return PIPS[face] ?? [];
}
