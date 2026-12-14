import type { PlayerId } from '../players';
import { isKiller, type BracketTournament, type Tournament } from '../tournament';
import { glicko2 } from './glicko2';
import type { Period, Rating, RatingSystem } from './types';

/** The rating system in use. Change this line to switch systems. */
export const ratingSystem: RatingSystem = glicko2;

/** One period per locked tournament, with every game actually played in it. */
export function periodsFrom(tournaments: readonly Tournament[]): Period[] {
  return tournaments
    .filter((t): t is BracketTournament => t.locked === true && t.deletedAt === undefined && !isKiller(t))
    .map((t) => ({
      id: t.id,
      at: t.createdAt,
      // Forfeits aren't recorded as results, so they don't count.
      games: t.bracket.results.map((r) => ({ winner: r.winner, loser: r.loser })),
    }));
}

export function computeRatings(tournaments: readonly Tournament[], system = ratingSystem): Map<PlayerId, Rating> {
  return system.compute(periodsFrom(tournaments));
}
