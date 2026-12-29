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

/** Who a player counts as, someone joined into another player being that player (see join.ts). */
export type Kept = (id: PlayerId) => PlayerId;
const themselves: Kept = (id) => id;

/** One period per locked tournament, with every game actually played in it. */
export function periodsFrom(tournaments: readonly Tournament[], kept = themselves): Period[] {
  return tournaments
    .filter((t): t is BracketTournament => t.locked === true && t.deletedAt === undefined && !isKiller(t))
    .map((t) => ({
      id: t.id,
      at: t.createdAt,
      // Forfeits aren't recorded as results, so they don't count.
      games: t.bracket.results
        .map((r) => ({ winner: kept(r.winner), loser: kept(r.loser) }))
        // Can't happen, as two who played each other can't be joined; but never a game against yourself.
        .filter((g) => g.winner !== g.loser),
    }));
}

export function computeRatings(tournaments: readonly Tournament[], system = ratingSystem, kept = themselves): Map<PlayerId, Rating> {
  return system.compute(periodsFrom(tournaments, kept));
}

/** One period per locked game of Killer, with everyone in the order they finished. */
export function killerPeriodsFrom(tournaments: readonly Tournament[], kept = themselves): RankedPeriod[] {
  return tournaments.filter(isKiller).flatMap((t) => {
    if (!t.locked || t.deletedAt !== undefined) return [];
    const order = finishingOrder(killerState(t));
    return order ? [{ id: t.id, at: t.createdAt, order: [...new Set(order.map(kept))] }] : [];
  });
}

export function computeKillerRatings(tournaments: readonly Tournament[], system = killerRatingSystem, kept = themselves): Map<PlayerId, Rating> {
  return system.compute(killerPeriodsFrom(tournaments, kept));
}
