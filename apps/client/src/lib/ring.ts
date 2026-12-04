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

/** Squares walked clockwise from `from` (excluded) to `to` (included); empty when equal or invalid. */
export function forwardPath(from: number, to: number, count: number): number[] {
  const valid = (n: number): boolean => Number.isInteger(n) && n >= 0 && n < count;
  if (!Number.isInteger(count) || count < 1 || !valid(from) || !valid(to) || from === to) return [];
  const steps = (to - from + count) % count;
  const path: number[] = [];
  for (let i = 1; i <= steps; i++) path.push((from + i) % count);
  return path;
}

/** Box of a grid cell in percent of the ring box (left, top, width, height). */
export interface CellBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Position of a 1-based cell on a `side x side` grid as percentages of the whole grid. */
export function cellBox(cell: RingCell, side: number): CellBox {
  const size = 100 / side;
  return { left: (cell.col - 1) * size, top: (cell.row - 1) * size, width: size, height: size };
}

/** Centre of token slot `i` of `n` (at most 6) in percent of its square; slots never share a position. */
export function tokenSlot(i: number, n: number): { x: number; y: number } {
  const count = Math.min(Math.max(Math.floor(n), 1), 6);
  const index = Math.min(Math.max(Math.floor(i), 0), count - 1);
  const cols = count === 1 ? 1 : count <= 4 ? 2 : 3;
  const rows = Math.ceil(count / cols);
  return {
    x: ((index % cols) + 0.5) * (100 / cols),
    y: (Math.floor(index / cols) + 0.5) * (100 / rows),
  };
}
