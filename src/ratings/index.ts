import type { PlayerId } from '../players';
import { isKiller, type BracketTournament, type Tournament } from '../tournament';
import { glicko2 } from './glicko2';
import { finishingOrder, killerState } from '../killer';
import type { Period, RankedPeriod, RankingSystem, Rating, RatingSystem } from './types';
import { wengLin } from './wengLin';

/** The rating system in use for double elimination. Change this line to switch systems. */
export const ratingSystem: RatingSystem = glicko2;
/** Killer has its own ratings, by finishing order: being good at one doesn't make you good at the other. */
export const killerRatingSystem: RankingSystem = wengLin;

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

/** One period per locked game of Killer, with everyone in the order they finished. */
export function killerPeriodsFrom(tournaments: readonly Tournament[]): RankedPeriod[] {
  return tournaments.filter(isKiller).flatMap((t) => {
    if (!t.locked || t.deletedAt !== undefined) return [];
    const order = finishingOrder(killerState(t));
    return order ? [{ id: t.id, at: t.createdAt, order }] : [];
  });
}

export function computeKillerRatings(tournaments: readonly Tournament[], system = killerRatingSystem): Map<PlayerId, Rating> {
  return system.compute(killerPeriodsFrom(tournaments));
}
