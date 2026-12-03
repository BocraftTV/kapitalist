import { FERRY_RENTS, UTILITY_MULTIPLIERS } from "../rules/constants.js";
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
    if (!Number.isInteger(g.houseCost) || g.houseCost <= 0) {
      errors.push(`group ${g.id} has an invalid house cost`);
    }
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
      const ladder = s.buildRents;
      const ladderOk =
        Array.isArray(ladder) &&
        ladder.length === 5 &&
        ladder.every((x, i) => Number.isInteger(x) && x > 0 && (i === 0 || x > ladder[i - 1]!)) &&
        ladder[0]! > s.rent;
      if (!ladderOk) errors.push(`square ${s.id} has an invalid build rent ladder`);
    } else if (s.kind === "ferry" || s.kind === "utility") {
      if (!Number.isInteger(s.price) || s.price <= 0) {
        errors.push(`square ${s.id} has an invalid price`);
      }
    } else if (s.kind === "tax") {
      if (!Number.isInteger(s.amount) || s.amount <= 0) {
        errors.push(`square ${s.id} has an invalid tax amount`);
      }
    } else if (s.kind === "card" && !deckIds.has(s.deckId)) {
      errors.push(`square ${s.id} references unknown deck ${s.deckId}`);
    }
  }
  if (board.squares.filter((s) => s.kind === "ferry").length > FERRY_RENTS.length) {
    errors.push(`board has more than ${FERRY_RENTS.length} ferries`);
  }
  if (board.squares.filter((s) => s.kind === "utility").length > UTILITY_MULTIPLIERS.length) {
    errors.push(`board has more than ${UTILITY_MULTIPLIERS.length} utilities`);
  }
  for (const g of board.groups) {
    if (!usedGroups.has(g.id)) errors.push(`group ${g.id} has no squares`);
  }
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
