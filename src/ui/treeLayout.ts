import { treeRows } from '../bracket/order';
import type { Match, MatchId } from '../bracket/types';

export interface Spot {
  /** Column, counted from 0. */
  column: number;
  /** Row, in card heights; can be fractional, so a match sits between its feeders. */
  row: number;
}

/** Places one bracket's matches as a tree: a column per round, rows from treeRows. */
export function layoutTree(matches: readonly Match[]): Map<MatchId, Spot> {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  const rows = treeRows(matches);
  return new Map(matches.map((m) => [m.id, { column: rounds.indexOf(m.round), row: rows.get(m.id)! }]));
}
