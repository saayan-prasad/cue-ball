import { describe, expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import type { Match, Side } from '../src/bracket/types';

const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
const onSide = (matches: Match[], side: Side) => matches.filter((m) => m.side === side);
const perRound = (matches: Match[]) => {
  const counts: number[] = [];
  for (const m of matches) counts[m.round - 1] = (counts[m.round - 1] ?? 0) + 1;
  return counts;
};

describe('buildBracket: winners bracket', () => {
  it('pairs eight players into 4 + 2 + 1 matches', () => {
    const w = onSide(buildBracket(names(8)).matches, 'W');
    expect(w.map((m) => m.id)).toEqual(['W1-1', 'W1-2', 'W1-3', 'W1-4', 'W2-1', 'W2-2', 'W3-1']);
    expect(w[0].slots).toEqual([{ seat: 'p1' }, { seat: 'p2' }]);
    expect(w[4].slots).toEqual([{ winnerOf: 'W1-1' }, { winnerOf: 'W1-2' }]);
  });

  it('plays two games with one waiting for five players, not three byes', () => {
    const w = onSide(buildBracket(names(5)).matches, 'W');
    expect(perRound(w)).toEqual([2, 1, 1]);
    // p5 waits in round 1, then plays first in round 2.
    expect(w[2].slots).toEqual([{ seat: 'p5' }, { winnerOf: 'W1-1' }]);
    // The winner of W1-2 waited in round 2 and meets them in the final.
    expect(w[3].slots).toEqual([{ winnerOf: 'W1-2' }, { winnerOf: 'W2-1' }]);
  });

  it('plays eight games in the first round with seventeen players', () => {
    expect(perRound(onSide(buildBracket(names(17)).matches, 'W'))).toEqual([8, 4, 2, 1, 1]);
  });

  it('refuses fewer than two players or duplicates', () => {
    expect(() => buildBracket(['a'])).toThrow();
    expect(() => buildBracket(['a', 'a'])).toThrow();
  });
});

describe('buildBracket: losers bracket', () => {
  it('lays out eight players as 2 + 2 + 1 + 1 matches', () => {
    const l = onSide(buildBracket(names(8)).matches, 'L');
    expect(l.map((m) => m.id)).toEqual(['L1-1', 'L1-2', 'L2-1', 'L2-2', 'L3-1', 'L4-1']);
    expect(l[0].slots).toEqual([{ loserOf: 'W1-1' }, { loserOf: 'W1-2' }]);
    // Round 2 brings in the winners bracket round 2 losers in reverse order.
    expect(l[2].slots).toEqual([{ winnerOf: 'L1-1' }, { loserOf: 'W2-2' }]);
    expect(l[3].slots).toEqual([{ winnerOf: 'L1-2' }, { loserOf: 'W2-1' }]);
    expect(l[4].slots).toEqual([{ winnerOf: 'L2-1' }, { winnerOf: 'L2-2' }]);
    // The losers final meets the loser of the winners final.
    expect(l[5].slots).toEqual([{ winnerOf: 'L3-1' }, { loserOf: 'W3-1' }]);
  });

  it('has one match fewer than it has players, for every size', () => {
    for (let n = 2; n <= 40; n++) {
      const { matches } = buildBracket(names(n));
      expect(onSide(matches, 'W')).toHaveLength(n - 1);
      // Everyone but the winners-bracket champion comes down; one comes out.
      expect(onSide(matches, 'L')).toHaveLength(n - 2);
    }
  });

  it('takes every winners-bracket loser exactly once', () => {
    for (let n = 2; n <= 40; n++) {
      const { matches } = buildBracket(names(n));
      const drops = matches.flatMap((m) => m.slots).flatMap((s) => ('loserOf' in s && s.loserOf !== 'GF1' ? [s.loserOf] : []));
      expect(drops.sort()).toEqual(onSide(matches, 'W').map((m) => m.id).sort());
    }
  });

  it('never makes anyone wait two rounds in a row', () => {
    for (let n = 2; n <= 40; n++) {
      const { matches } = buildBracket(names(n));
      const byId = new Map(matches.map((m) => [m.id, m]));
      for (const m of matches.filter((x) => x.side !== 'F')) {
        for (const s of m.slots) {
          if ('seat' in s) expect(m.round, `${n} players, ${m.id}`).toBeLessThanOrEqual(2);
          if ('winnerOf' in s) {
            const from = byId.get(s.winnerOf)!;
            if (from.side === m.side) expect(m.round - from.round, `${n} players, ${m.id}`).toBeLessThanOrEqual(2);
          }
        }
      }
    }
  });
});

describe('match numbers', () => {
  it('numbers the matches 1, 2, 3, ... through both brackets and the final', () => {
    for (const n of [2, 5, 8, 17]) {
      const numbers = buildBracket(names(n)).matches.map((m) => m.number);
      expect(numbers).toEqual(numbers.map((_, i) => i + 1));
    }
  });
});

describe('buildBracket: grand final', () => {
  it('meets the two bracket champions, with a reset match', () => {
    const f = onSide(buildBracket(names(8)).matches, 'F');
    expect(f).toEqual([
      { id: 'GF1', number: 14, side: 'F', round: 1, slots: [{ winnerOf: 'W3-1' }, { winnerOf: 'L4-1' }] },
      { id: 'GF2', number: 15, side: 'F', round: 2, slots: [{ winnerOf: 'GF1' }, { loserOf: 'GF1' }], reset: true },
    ]);
  });

  it('takes the first-round loser straight to the final with two players', () => {
    const f = buildBracket(names(2)).matches.find((m) => m.id === 'GF1')!;
    expect(f.slots).toEqual([{ winnerOf: 'W1-1' }, { loserOf: 'W1-1' }]);
  });
});
