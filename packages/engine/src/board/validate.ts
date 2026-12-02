import type { BoardDefinition } from "./types.js";

export type BoardValidation = { ok: true } | { ok: false; errors: string[] };

export const MIN_SQUARES = 4;

export function validateBoard(board: BoardDefinition): BoardValidation {
  const errors: string[] = [];
  if (board.name.trim() === "") errors.push("board has an empty name");
  if (board.squares.length < MIN_SQUARES) {
    errors.push(`board needs at least ${MIN_SQUARES} squares`);
  }
  const ids = new Set<string>();
  for (const s of board.squares) {
    if (ids.has(s.id)) errors.push(`duplicate square id: ${s.id}`);
    ids.add(s.id);
    if (s.name.trim() === "") errors.push(`square ${s.id} has an empty name`);
  }
  if (board.squares[0]?.kind !== "start") errors.push("square 0 must be the start square");
  if (board.squares.filter((s) => s.kind === "start").length !== 1) {
    errors.push("board needs exactly one start square");
  }

  if (board.squares.filter((s) => s.kind === "jail").length !== 1) {
    errors.push("board needs exactly one jail square");
  }

  const groupIds = new Set<string>();
  for (const g of board.groups) {
    if (groupIds.has(g.id)) errors.push(`duplicate group id: ${g.id}`);
    groupIds.add(g.id);
    if (g.name.trim() === "") errors.push(`group ${g.id} has an empty name`);
  }
  const usedGroups = new Set<string>();
  const deckIds = new Set<string>();
  for (const d of board.deckIds) {
    if (deckIds.has(d)) errors.push(`duplicate deck id: ${d}`);
    deckIds.add(d);
  }
  for (const s of board.squares) {
    if (s.kind === "property") {
      if (!groupIds.has(s.groupId)) {
        errors.push(`square ${s.id} references unknown group ${s.groupId}`);
      }
      usedGroups.add(s.groupId);
      if (!Number.isInteger(s.price) || s.price <= 0) {
        errors.push(`square ${s.id} has an invalid price`);
      }
      if (!Number.isInteger(s.rent) || s.rent <= 0) {
        errors.push(`square ${s.id} has an invalid rent`);
      }
    } else if (s.kind === "card" && !deckIds.has(s.deckId)) {
      errors.push(`square ${s.id} references unknown deck ${s.deckId}`);
    }
  }
  for (const g of board.groups) {
    if (!usedGroups.has(g.id)) errors.push(`group ${g.id} has no squares`);
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
