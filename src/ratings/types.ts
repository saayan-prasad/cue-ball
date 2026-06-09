import type { PlayerId } from '../players';

export interface Game {
  winner: PlayerId;
  loser: PlayerId;
}

/** One rating period: here, one finished tournament. */
export interface Period {
  id: string;
  at: number;
  games: Game[];
}

export interface Rating {
  /** Around 1500 for an average player. */
  rating: number;
  /** How unsure the rating still is; lower is surer. */
  deviation: number;
  games: number;
  /** Too few games to trust yet. */
  provisional: boolean;
}

/**
 * A way of turning game results into ratings. Ratings are never stored: they
 * are worked out from every finished tournament each time, so a different
 * system can be swapped in and everything recalculated.
 */
export interface RatingSystem {
  name: string;
  compute(periods: readonly Period[]): Map<PlayerId, Rating>;
}
