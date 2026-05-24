import type { Match, MatchId } from './types';

/**
 * Rows for drawing one bracket as a tree, with no crossing lines: start from
 * the bracket's last match and work back through where its players come from,
 * top spot first. Matches that nothing in this bracket feeds get the next free
 * row; every other match sits level with the middle of the matches feeding it.
 * Each match's feeders then take up a block of rows of their own, so no line
 * crosses another or runs behind a card.
 */
export function treeRows(matches: readonly Match[]): Map<MatchId, number> {
  const byId = new Map(matches.map((m) => [m.id, m]));
  const fedInto = new Set(
    matches.flatMap((m) => m.slots.flatMap((s) => ('winnerOf' in s && byId.has(s.winnerOf) ? [s.winnerOf] : []))),
  );
  const rows = new Map<MatchId, number>();
  let next = 0;

  const visit = (match: Match): number => {
    const known = rows.get(match.id);
    if (known !== undefined) return known;
    const feeders = [
      ...new Set(match.slots.flatMap((s) => ('winnerOf' in s && byId.has(s.winnerOf) ? [s.winnerOf] : []))),
    ];
    const feederRows = feeders.map((id) => visit(byId.get(id)!));
    const row = feederRows.length ? (feederRows[0] + feederRows[feederRows.length - 1]) / 2 : next++;
    rows.set(match.id, row);
    return row;
  };

  // The last match (the one feeding nothing here) is the root of the tree.
  for (const match of matches) if (!fedInto.has(match.id)) visit(match);
  return rows;
}
