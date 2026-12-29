import type { PlayerId } from '../players';
import type { RankingSystem, Rating } from './types';

// The Weng-Lin rating system with the Plackett-Luce model, from Ruby C. Weng
// and Chih-Jen Lin, "A Bayesian Approximation Method for Online Ranking",
// Journal of Machine Learning Research 12 (2011), Algorithm 4. It's what
// OpenSkill uses, and is made for games like Killer where everyone plays at
// once and the result is a finishing order: each game is rated once, as a
// whole, not as a heap of separate wins and losses.

/** A player's skill (mu) and how unsure it is (sigma), on the paper's scale. */
export interface Skill {
  mu: number;
  sigma: number;
}

const START: Skill = { mu: 25, sigma: 25 / 3 };
/** How much luck there is in a single game. */
const BETA = 25 / 6;
/** Keeps sigma from ever reaching zero. */
const KAPPA = 0.0001;
/**
 * Shown on the same scale as the other ratings: everyone starts at 1500,
 * and a new player's uncertainty is 350, as in Glicko-2.
 */
const SCALE = 350 / START.sigma;
/**
 * A rating is provisional ("new") with fewer games than this. Not by how
 * unsure it is: in Killer the uncertainty only shrinks slowly, so after dozens
 * of games everyone was still "new".
 */
const PROVISIONAL_GAMES = 5;

/** Everyone's skill after one game, `order` being the finishing order, the winner first. */
export function rateGame(order: readonly Skill[]): Skill[] {
  const c = Math.sqrt(order.reduce((sum, s) => sum + s.sigma ** 2 + BETA ** 2, 0));
  const strength = order.map((s) => Math.exp(s.mu / c));
  // For each place, the strengths of that player and everyone who finished below them.
  const below = strength.map((_, q) => strength.slice(q).reduce((a, b) => a + b, 0));
  return order.map((s, i) => {
    let omega = 0;
    let delta = 0;
    // Each player who finished at or above this one.
    for (let q = 0; q <= i; q++) {
      const share = strength[i] / below[q];
      omega += q === i ? 1 - share : -share;
      delta += share * (1 - share);
    }
    const gamma = s.sigma / c;
    return {
      mu: s.mu + (s.sigma ** 2 / c) * omega,
      sigma: s.sigma * Math.sqrt(Math.max(1 - (gamma * s.sigma ** 2 * delta) / c ** 2, KAPPA)),
    };
  });
}

export const wengLin: RankingSystem = {
  name: 'Weng-Lin',
  compute(periods) {
    const skills = new Map<PlayerId, Skill>();
    const counts = new Map<PlayerId, number>();
    for (const period of [...periods].sort((a, b) => a.at - b.at)) {
      if (period.order.length < 2) continue;
      const after = rateGame(period.order.map((p) => skills.get(p) ?? START));
      period.order.forEach((player, i) => {
        skills.set(player, after[i]);
        counts.set(player, (counts.get(player) ?? 0) + 1);
      });
    }
    const ratings = new Map<PlayerId, Rating>();
    for (const [player, s] of skills) {
      const games = counts.get(player) ?? 0;
      const deviation = s.sigma * SCALE;
      ratings.set(player, {
        rating: 1500 + (s.mu - START.mu) * SCALE,
        deviation,
        games,
        provisional: games < PROVISIONAL_GAMES,
      });
    }
    return ratings;
  },
};
