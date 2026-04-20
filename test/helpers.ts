import { buildBracket } from '../src/bracket/build';
import { recordResult, resolve, type MatchView } from '../src/bracket/resolve';
import type { Bracket } from '../src/bracket/types';
import type { PlayerId } from '../src/players';

export const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

/** Players named p1, p2, ...: by default the lower number always wins. */
export const lowerNumberWins = (view: MatchView): PlayerId => {
  const [a, b] = view.players as [PlayerId, PlayerId];
  return Number(a.slice(1)) < Number(b.slice(1)) ? a : b;
};

/** Plays ready matches until there are none (or `limit` have been played). */
export function playOut(bracket: Bracket, pick = lowerNumberWins, limit = Infinity): Bracket {
  for (let played = 0; played < limit; played++) {
    const ready = [...resolve(bracket).values()].find((v) => v.state === 'ready');
    if (!ready) break;
    bracket = recordResult(bracket, ready.match.id, pick(ready), played);
  }
  return bracket;
}

export const fresh = (n: number) => buildBracket(names(n));
