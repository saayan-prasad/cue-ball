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
