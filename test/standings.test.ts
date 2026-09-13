import { describe, expect, it } from 'vitest';
import { recordResult, resolve } from '../src/bracket/resolve';
import { ordinal, podium, standings } from '../src/bracket/standings';
import { fresh, playOut } from './helpers';

describe('standings', () => {
  it('has none until there is a winner', () => {
    expect(standings(resolve(playOut(fresh(8), undefined, 6)))).toBeUndefined();
  });

  it('places everyone once, the winner first', () => {
    for (let n = 2; n <= 24; n++) {
      const list = standings(resolve(playOut(fresh(n))))!;
      expect(list[0]).toEqual({ place: 1, players: ['p1'] });
      const everyone = list.flatMap((s) => s.players).sort();
      expect(everyone).toEqual(Array.from({ length: n }, (_, i) => `p${i + 1}`).sort());
    }
  });

  it('shares places between players knocked out in the same round', () => {
    const list = standings(resolve(playOut(fresh(8))))!;
    expect(list.map((s) => [s.place, s.players.length])).toEqual([
      [1, 1],
      [2, 1],
      [3, 1],
      [4, 1],
      [5, 2],
      [7, 2],
    ]);
  });

  it('makes the reset loser runner-up', () => {
    const b = playOut(recordResult(fresh(4), 'W1-1', 'p2'));
    const list = standings(resolve(b))!;
    expect(list.slice(0, 2)).toEqual([
      { place: 1, players: ['p1'] },
      { place: 2, players: ['p2'] },
    ]);
  });

  it('writes ordinals', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101].map(ordinal)).toEqual([
      '1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st',
    ]);
  });
});

describe('podium', () => {
  it('keeps the top three places, with ties', () => {
    const list = [
      { place: 1, players: ['a'] },
      { place: 2, players: ['b'] },
      { place: 3, players: ['c', 'd'] },
      { place: 5, players: ['e'] },
    ];
    expect(podium(list).map((s) => s.place)).toEqual([1, 2, 3]);
  });
});
