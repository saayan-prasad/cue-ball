import { describe, expect, it } from 'vitest';
import { bracketSize, buildBracket } from '../src/bracket/build';

const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

describe('bracketSize', () => {
  it('rounds up to a power of two', () => {
    expect([2, 3, 4, 5, 8, 9, 16, 17].map(bracketSize)).toEqual([2, 4, 4, 8, 8, 16, 16, 32]);
  });
});

describe('buildBracket: winners bracket', () => {
  it('pairs eight players into 4 + 2 + 1 matches', () => {
    const w = buildBracket(names(8)).matches.filter((m) => m.side === 'W');
    expect(w.map((m) => m.id)).toEqual(['W1-1', 'W1-2', 'W1-3', 'W1-4', 'W2-1', 'W2-2', 'W3-1']);
    expect(w[0].slots).toEqual([{ seat: 'p1' }, { seat: 'p2' }]);
    expect(w[4].slots).toEqual([{ winnerOf: 'W1-1' }, { winnerOf: 'W1-2' }]);
  });

  it('gives byes to fill the bracket, never two in one match', () => {
    for (let n = 2; n <= 33; n++) {
      const first = buildBracket(names(n)).matches.filter((m) => m.side === 'W' && m.round === 1);
      const seats = first.flatMap((m) => m.slots.map((s) => ('seat' in s ? s.seat : undefined)));
      expect(seats.filter((s) => s === null)).toHaveLength(bracketSize(n) - n);
      expect(seats.filter((s) => s !== null).sort()).toEqual(names(n).sort());
      expect(first.every((m) => m.slots.some((s) => 'seat' in s && s.seat !== null))).toBe(true);
    }
  });

  it('spreads the byes out', () => {
    const first = buildBracket(names(6)).matches.filter((m) => m.side === 'W' && m.round === 1);
    const withBye = first.map((m) => m.slots.some((s) => 'seat' in s && s.seat === null));
    expect(withBye).toEqual([true, false, true, false]);
  });

  it('refuses fewer than two players or duplicates', () => {
    expect(() => buildBracket(['a'])).toThrow();
    expect(() => buildBracket(['a', 'a'])).toThrow();
  });
});

describe('buildBracket: losers bracket', () => {
  it('has no losers bracket for two players', () => {
    expect(buildBracket(names(2)).matches.filter((m) => m.side === 'L')).toEqual([]);
  });

  it('lays out eight players as 2 + 2 + 1 + 1 matches', () => {
    const l = buildBracket(names(8)).matches.filter((m) => m.side === 'L');
    expect(l.map((m) => m.id)).toEqual(['L1-1', 'L1-2', 'L2-1', 'L2-2', 'L3-1', 'L4-1']);
    expect(l[0].slots).toEqual([{ loserOf: 'W1-1' }, { loserOf: 'W1-2' }]);
    // Round 2 brings in the winners bracket round 2 losers in reverse order.
    expect(l[2].slots).toEqual([{ winnerOf: 'L1-1' }, { loserOf: 'W2-2' }]);
    expect(l[3].slots).toEqual([{ winnerOf: 'L1-2' }, { loserOf: 'W2-1' }]);
    expect(l[4].slots).toEqual([{ winnerOf: 'L2-1' }, { winnerOf: 'L2-2' }]);
    // The losers final meets the loser of the winners final.
    expect(l[5].slots).toEqual([{ winnerOf: 'L3-1' }, { loserOf: 'W3-1' }]);
  });

  it('takes every winners-bracket loser exactly once', () => {
    for (const n of [3, 4, 5, 8, 9, 16, 32]) {
      const { matches } = buildBracket(names(n));
      const wins = matches.filter((m) => m.side === 'W').map((m) => m.id);
      const drops = matches
        .filter((m) => m.side === 'L')
        .flatMap((m) => m.slots)
        .flatMap((s) => ('loserOf' in s ? [s.loserOf] : []));
      // All but the winners final drop into the losers bracket here; the
      // winners final loser too, except with two players (no losers bracket).
      expect(drops.sort()).toEqual(wins.sort());
      expect(matches.filter((m) => m.side === 'L')).toHaveLength(bracketSize(n) - 2);
    }
  });
});

describe('buildBracket: grand final', () => {
  it('meets the two bracket champions, with a reset match', () => {
    const f = buildBracket(names(8)).matches.filter((m) => m.side === 'F');
    expect(f).toEqual([
      { id: 'GF1', side: 'F', round: 1, slots: [{ winnerOf: 'W3-1' }, { winnerOf: 'L4-1' }] },
      { id: 'GF2', side: 'F', round: 2, slots: [{ winnerOf: 'GF1' }, { loserOf: 'GF1' }], reset: true },
    ]);
  });

  it('takes the first-round loser straight to the final with two players', () => {
    const f = buildBracket(names(2)).matches.find((m) => m.id === 'GF1')!;
    expect(f.slots).toEqual([{ winnerOf: 'W1-1' }, { loserOf: 'W1-1' }]);
  });
});
