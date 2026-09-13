import type { PlayerId } from '../players';
import { buildBracket } from './build';
import { resolve } from './resolve';
import type { Bracket, LateLoser, Result } from './types';

/**
 * Builds the bracket afresh for a new draw and carries over every result:
 * each one moves to the match where the same two players meet on the same
 * side. Returns undefined if any game already played has no place in the new
 * bracket, because played games must never change.
 */
export function rebuild(
  old: Bracket,
  draw: readonly PlayerId[],
  lateLosers: readonly LateLoser[] = [],
): Bracket | undefined {
  const sideOf = new Map(old.matches.map((m) => [m.id, m.side]));
  const pending: Result[] = [...old.results].sort((a, b) => a.at - b.at);
  let next: Bracket;
  try {
    next = { ...buildBracket(draw, lateLosers), withdrawn: old.withdrawn };
  } catch {
    return undefined;
  }

  let found = true;
  while (pending.length > 0 && found) {
    found = false;
    for (const view of resolve(next).values()) {
      if (view.state !== 'ready') continue;
      const [a, b] = view.players;
      const index = pending.findIndex(
        (r) =>
          sideOf.get(r.match) === view.match.side &&
          ((r.winner === a && r.loser === b) || (r.winner === b && r.loser === a)),
      );
      if (index === -1) continue;
      const [result] = pending.splice(index, 1);
      next = { ...next, results: [...next.results, { ...result, match: view.match.id }] };
      found = true;
      break; // The new result decides who is in later matches: look again.
    }
  }
  return pending.length === 0 ? next : undefined;
}
