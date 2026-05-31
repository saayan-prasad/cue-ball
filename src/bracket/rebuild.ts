import type { PlayerId } from '../players';
import { buildBracket } from './build';
import { isDecided, resolve } from './resolve';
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

/** Players whose first winners-bracket game hasn't been played (or forfeited). */
export function notYetPlayed(bracket: Bracket, draw: readonly PlayerId[]): PlayerId[] {
  const views = [...resolve(bracket).values()];
  return draw.filter((player) => {
    const first = views.find((v) => v.match.side === 'W' && v.match.slots.some((s) => 'seat' in s && s.seat === player));
    return first !== undefined && !isDecided(first);
  });
}

/**
 * A new random draw that only moves players who haven't played yet, or
 * undefined if there is none (fewer than two of them, or games later in the
 * bracket depend on where they are).
 */
export function mixDraw(
  bracket: Bracket,
  draw: readonly PlayerId[],
  lateLosers: readonly LateLoser[] = [],
  random = Math.random,
): { draw: PlayerId[]; bracket: Bracket } | undefined {
  const movable = notYetPlayed(bracket, draw);
  if (movable.length < 2) return undefined;
  const positions = movable.map((p) => draw.indexOf(p));
  for (let attempt = 0; attempt < 200; attempt++) {
    const order = [...movable];
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
    if (order.every((p, i) => p === movable[i])) continue;
    const next = [...draw];
    positions.forEach((pos, i) => (next[pos] = order[i]));
    const rebuilt = rebuild(bracket, next, lateLosers);
    if (rebuilt) return { draw: next, bracket: rebuilt };
  }
  return undefined;
}
