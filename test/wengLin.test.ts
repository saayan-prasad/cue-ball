import { describe, expect, it } from 'vitest';
import { finish } from '../src/lock';
import { computeKillerRatings, computeRatings } from '../src/ratings';
import { rateGame, wengLin } from '../src/ratings/wengLin';
import { createKiller, killerState, shoot } from '../src/killer';
import type { KillerTournament } from '../src/tournament';

const fresh = { mu: 25, sigma: 25 / 3 };

describe('Weng-Lin (Plackett-Luce)', () => {
  it('matches the numbers worked out by hand for two new players', () => {
    // c² = 2(σ² + β²); the winner's share is ½, so μ moves by σ²/c · ½.
    const [winner, loser] = rateGame([fresh, fresh]);
    expect(winner.mu).toBeCloseTo(27.635, 3);
    expect(loser.mu).toBeCloseTo(22.365, 3);
    expect(winner.sigma).toBeCloseTo(8.0655, 3);
    expect(loser.sigma).toBeCloseTo(winner.sigma, 10);
  });

  it('rewards finishing higher, and is surer of everyone after a game', () => {
    const after = rateGame(Array.from({ length: 6 }, () => fresh));
    for (let i = 1; i < after.length; i++) expect(after[i].mu).toBeLessThan(after[i - 1].mu);
    for (const s of after) expect(s.sigma).toBeLessThan(fresh.sigma);
    // Among equals, what the winner gains the others lose.
    expect(after.reduce((sum, s) => sum + s.mu, 0)).toBeCloseTo(6 * 25, 6);
  });

  it('moves a strong player less for beating weak ones than for losing to them', () => {
    const strong = { mu: 32, sigma: 4 };
    const weak = { mu: 20, sigma: 4 };
    const won = rateGame([strong, weak, weak])[0].mu - strong.mu;
    const lost = strong.mu - rateGame([weak, weak, strong])[2].mu;
    expect(won).toBeGreaterThan(0);
    expect(lost).toBeGreaterThan(won);
  });

  it('starts everyone at 1500 and marks a rating new until it has a few games', () => {
    const ratings = wengLin.compute([{ id: 'g', at: 0, order: ['a', 'b', 'c'] }]);
    expect(ratings.get('a')!.rating).toBeGreaterThan(1500);
    expect(ratings.get('c')!.rating).toBeLessThan(1500);
    expect(ratings.get('a')).toMatchObject({ games: 1, provisional: true });
  });

  it('stops marking a rating new after 5 games, however unsure it still is', () => {
    const games = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `g${i}`, at: i, order: i % 2 ? ['a', 'b', 'c', 'd'] : ['d', 'c', 'b', 'a'] }));
    expect(wengLin.compute(games(4)).get('a')).toMatchObject({ games: 4, provisional: true });
    expect(wengLin.compute(games(5)).get('a')).toMatchObject({ games: 5, provisional: false });
  });
});

describe('Killer ratings', () => {
  /** A game everyone finishes in the order given: whoever is last in it of those left loses their life. */
  const game = (order: string[], at: number): KillerTournament => {
    let t = createKiller('Killer', order, 1, at);
    for (let state = killerState(t); state.winner === undefined; state = killerState(t)) {
      const last = order.filter((p) => state.lives.get(p)! > 0).at(-1);
      t = shoot(t, state.turn === last ? 'lose' : 'keep', t.shots.length);
    }
    return t;
  };

  it('count only locked games, by finishing order, apart from bracket ratings', () => {
    const locked = finish(game(['a', 'b', 'c'], 1));
    const playing = game(['c', 'b', 'a'], 2);
    const ratings = computeKillerRatings([locked, playing]);
    expect(ratings.get('a')!.rating).toBeGreaterThan(ratings.get('b')!.rating);
    expect(ratings.get('b')!.rating).toBeGreaterThan(ratings.get('c')!.rating);
    expect(ratings.get('a')!.games).toBe(1);
    expect(computeRatings([locked]).size).toBe(0);
  });
});
