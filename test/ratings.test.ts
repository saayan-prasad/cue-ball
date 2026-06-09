import { describe, expect, it } from 'vitest';
import { glicko2, idle, periodLength, toState, update } from '../src/ratings/glicko2';
import { computeRatings } from '../src/ratings';
import { createTournament } from '../src/tournament';
import { playOut } from './helpers';

describe('Glicko-2 maths', () => {
  it('matches the worked example in Glickman’s paper', () => {
    // A 1500 player (RD 200) beats a 1400 (RD 30), loses to a 1550 (RD 100) and a 1700 (RD 300).
    const after = update(toState(1500, 200), [
      { ...toState(1400, 30), score: 1 },
      { ...toState(1550, 100), score: 0 },
      { ...toState(1700, 300), score: 0 },
    ]);
    expect(1500 + after.mu * 173.7178).toBeCloseTo(1464.06, 1);
    expect(after.phi * 173.7178).toBeCloseTo(151.52, 1);
    expect(after.sigma).toBeCloseTo(0.059996, 5);
  });

  it('makes an idle player less certain, by less over a shorter period', () => {
    const s = toState(1600, 80);
    expect(idle(s, 1).phi).toBeGreaterThan(idle(s, 0.3).phi);
    expect(idle(s, 0.3).phi).toBeGreaterThan(s.phi);
  });

  it('scales the period with the number of games, within limits', () => {
    expect(periodLength(20)).toBe(1);
    expect(periodLength(10)).toBe(0.5);
    expect(periodLength(0)).toBe(0.1);
    expect(periodLength(500)).toBe(3);
  });
});

describe('ratings from games', () => {
  it('rates winners above losers and starts everyone at 1500', () => {
    const r = glicko2.compute([{ id: 'a', at: 1, games: [{ winner: 'ann', loser: 'bob' }] }]);
    expect(r.get('ann')!.rating).toBeGreaterThan(1500);
    expect(r.get('bob')!.rating).toBeLessThan(1500);
    expect(r.get('ann')!.provisional).toBe(true);
  });

  it('becomes surer, and stops being provisional, with more games', () => {
    const periods = Array.from({ length: 12 }, (_, i) => ({
      id: `t${i}`,
      at: i,
      games: [
        { winner: 'ann', loser: 'bob' },
        { winner: 'bob', loser: 'cat' },
        { winner: 'ann', loser: 'cat' },
        { winner: 'cat', loser: 'bob' },
      ],
    }));
    const r = glicko2.compute(periods);
    expect(r.get('ann')!.rating).toBeGreaterThan(r.get('bob')!.rating);
    expect(r.get('ann')!.games).toBe(24);
    expect(r.get('ann')!.provisional).toBe(false);
  });

  it('counts only locked tournaments', () => {
    const t = createTournament('x', ['p1', 'p2', 'p3', 'p4']);
    const played = { ...t, bracket: playOut(t.bracket) };
    expect(computeRatings([played]).size).toBe(0);
    const ratings = computeRatings([{ ...played, locked: true }]);
    expect(ratings.size).toBe(4);
    expect(ratings.get('p1')!.rating).toBeGreaterThan(ratings.get('p4')!.rating);
  });
});
