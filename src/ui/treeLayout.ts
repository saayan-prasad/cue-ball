import type { Match, MatchId } from '../bracket/types';

export interface Spot {
  /** Column, counted from 0. */
  column: number;
  /** Row, in card heights; can be fractional, so a match sits between its feeders. */
  row: number;
}

/**
 * Places one bracket's matches as a tree: a column per round, and each match
 * level with the middle of the matches that feed it. Matches fed from
 * elsewhere (first-round games, the losers bracket's first games) are stacked
 * from the top. Cards in a column are then pushed apart so none overlap.
 */
export function layoutTree(matches: readonly Match[]): Map<MatchId, Spot> {
  const rounds = [...new Set(matches.map((m) => m.round))].sort((a, b) => a - b);
  const ids = new Set(matches.map((m) => m.id));
  const spots = new Map<MatchId, Spot>();
  let nextFree = 0;

  rounds.forEach((round, column) => {
    const inRound = matches.filter((m) => m.round === round);
    const placed = inRound.map((m) => {
      const feeders = m.slots.flatMap((s) => ('winnerOf' in s && ids.has(s.winnerOf) ? [spots.get(s.winnerOf)!] : []));
      const row = feeders.length ? feeders.reduce((sum, f) => sum + f.row, 0) / feeders.length : nextFree++;
      return { id: m.id, row };
    });
    placed.sort((a, b) => a.row - b.row);
    placed.forEach((p, i) => {
      if (i > 0) p.row = Math.max(p.row, placed[i - 1].row + 1);
      spots.set(p.id, { column, row: p.row });
    });
  });
  return spots;
}
