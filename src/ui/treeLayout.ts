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

/**
 * The same tree once the columns before `first` have been scrolled out of
 * sight: from `first` on, the matches pack together as if that column were the
 * first round, so later rounds aren't held apart by matches nobody can see.
 * The columns before it keep their rows.
 */
export function packFrom(matches: readonly Match[], first: number): Map<MatchId, Spot> {
  const spots = layoutTree(matches);
  if (first <= 0) return spots;
  const seen = matches.filter((m) => spots.get(m.id)!.column >= first);
  if (seen.length === 0) return spots;
  const rows = treeRows(seen);
  return new Map(
    matches.map((m) => {
      const spot = spots.get(m.id)!;
      return [m.id, spot.column >= first ? { column: spot.column, row: rows.get(m.id)! } : spot];
    }),
  );
}
