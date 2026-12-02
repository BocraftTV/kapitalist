/** A 1-based CSS grid cell. */
export interface RingCell {
  row: number;
  col: number;
}

/**
 * Layout of a square ring: clockwise from the top-left corner on a `side x side` grid, side = count / 4 + 1.
 * Returns `null` unless count is a positive multiple of 4 (and at least 4).
 */
export function ringLayout(count: number): RingCell[] | null {
  if (!Number.isInteger(count) || count < 4 || count % 4 !== 0) return null;
  const side = count / 4 + 1;
  const edge = side - 1;
  const cells: RingCell[] = [];
  for (let i = 0; i < count; i++) {
    const k = i % edge;
    switch (Math.floor(i / edge)) {
      case 0:
        cells.push({ row: 1, col: 1 + k });
        break;
      case 1:
        cells.push({ row: 1 + k, col: side });
        break;
      case 2:
        cells.push({ row: side, col: side - k });
        break;
      default:
        cells.push({ row: side - k, col: 1 });
    }
  }
  return cells;
}
