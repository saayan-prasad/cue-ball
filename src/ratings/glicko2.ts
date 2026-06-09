import type { PlayerId } from '../players';
import type { Rating, RatingSystem } from './types';

// Glicko-2, as described by Mark Glickman in "Example of the Glicko-2 system"
// (2012), http://www.glicko.net/glicko/glicko2.pdf. Step numbers below follow it.

const SCALE = 173.7178;
const START_RATING = 1500;
const START_DEVIATION = 350;
const START_VOLATILITY = 0.06;
/** How much volatility can change; the paper suggests 0.3 to 1.2. */
const TAU = 0.5;
/**
 * The number of games that counts as one full rating period. A tournament
 * with fewer games counts as less time passing, so the ratings of people who
 * missed it become less certain by less.
 */
export const GAMES_PER_PERIOD = 20;
/**
 * A rating is provisional with fewer games than this, or once it has become
 * this unsure again (say, after a long time away).
 */
const PROVISIONAL_GAMES = 10;
const PROVISIONAL_DEVIATION = 200;

export interface State {
  mu: number;
  phi: number;
  sigma: number;
}

export interface Opponent {
  mu: number;
  phi: number;
  /** 1 for a win, 0 for a loss. */
  score: number;
}

const g = (phi: number) => 1 / Math.sqrt(1 + (3 * phi * phi) / (Math.PI * Math.PI));
const expected = (mu: number, opp: { mu: number; phi: number }) => 1 / (1 + Math.exp(-g(opp.phi) * (mu - opp.mu)));

/** How long a period with this many games lasts, in full periods. */
export function periodLength(games: number): number {
  return Math.min(3, Math.max(0.1, games / GAMES_PER_PERIOD));
}

/** Step 6 alone: a player who didn't play becomes less certain as time passes. */
export function idle(state: State, length = 1): State {
  return { ...state, phi: Math.sqrt(state.phi ** 2 + length * state.sigma ** 2) };
}

/** Steps 3 to 7: one player's new state after their games in a period. */
export function update(state: State, opponents: readonly Opponent[], length = 1): State {
  if (opponents.length === 0) return idle(state, length);
  const { mu, phi, sigma } = state;

  // Step 3: the estimated variance from the games alone.
  let sum = 0;
  for (const o of opponents) {
    const e = expected(mu, o);
    sum += g(o.phi) ** 2 * e * (1 - e);
  }
  const v = 1 / sum;

  // Step 4: the estimated improvement.
  let improvement = 0;
  for (const o of opponents) improvement += g(o.phi) * (o.score - expected(mu, o));
  const delta = v * improvement;

  // Step 5: the new volatility, by the Illinois algorithm.
  const a = Math.log(sigma ** 2);
  const f = (x: number) => {
    const ex = Math.exp(x);
    const d = phi ** 2 + v + ex;
    return (ex * (delta ** 2 - phi ** 2 - v - ex)) / (2 * d * d) - (x - a) / TAU ** 2;
  };
  let A = a;
  let B: number;
  if (delta ** 2 > phi ** 2 + v) {
    B = Math.log(delta ** 2 - phi ** 2 - v);
  } else {
    let k = 1;
    while (f(a - k * TAU) < 0) k++;
    B = a - k * TAU;
  }
  let fA = f(A);
  let fB = f(B);
  while (Math.abs(B - A) > 1e-6) {
    const C = A + ((A - B) * fA) / (fB - fA);
    const fC = f(C);
    if (fC * fB <= 0) {
      A = B;
      fA = fB;
    } else {
      fA /= 2;
    }
    B = C;
    fB = fC;
  }
  const newSigma = Math.exp(A / 2);

  // Step 6: uncertainty grows with the time the period stands for.
  const phiStar = Math.sqrt(phi ** 2 + length * newSigma ** 2);

  // Step 7: the new rating and deviation.
  const newPhi = 1 / Math.sqrt(1 / phiStar ** 2 + 1 / v);
  return { mu: mu + newPhi ** 2 * improvement, phi: newPhi, sigma: newSigma };
}

export const toState = (rating: number, deviation: number, volatility = START_VOLATILITY): State => ({
  mu: (rating - START_RATING) / SCALE,
  phi: deviation / SCALE,
  sigma: volatility,
});

export const glicko2: RatingSystem = {
  name: 'Glicko-2',
  compute(periods) {
    const states = new Map<PlayerId, State>();
    const counts = new Map<PlayerId, number>();
    const start = toState(START_RATING, START_DEVIATION);

    for (const period of [...periods].sort((a, b) => a.at - b.at)) {
      const length = periodLength(period.games.length);
      // Everyone's games are scored against opponents' ratings from before the period.
      const before = new Map(states);
      const opponents = new Map<PlayerId, Opponent[]>();
      const add = (player: PlayerId, opponent: PlayerId, score: number) => {
        const o = before.get(opponent) ?? start;
        opponents.set(player, [...(opponents.get(player) ?? []), { mu: o.mu, phi: o.phi, score }]);
        counts.set(player, (counts.get(player) ?? 0) + 1);
      };
      for (const game of period.games) {
        add(game.winner, game.loser, 1);
        add(game.loser, game.winner, 0);
      }
      for (const [player, state] of before) {
        if (!opponents.has(player)) states.set(player, idle(state, length));
      }
      for (const [player, games] of opponents) {
        states.set(player, update(before.get(player) ?? start, games, length));
      }
    }

    const ratings = new Map<PlayerId, Rating>();
    for (const [player, s] of states) {
      const deviation = Math.min(START_DEVIATION, s.phi * SCALE);
      ratings.set(player, {
        rating: START_RATING + s.mu * SCALE,
        deviation,
        games: counts.get(player) ?? 0,
        provisional: (counts.get(player) ?? 0) < PROVISIONAL_GAMES || deviation > PROVISIONAL_DEVIATION,
      });
    }
    return ratings;
  },
};
