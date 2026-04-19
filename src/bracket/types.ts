import type { PlayerId } from '../players';

export type MatchId = string;

/** Who sits in a slot: a player, or null for a bye (nobody). */
export type Occupant = PlayerId | null;

/** Where a slot's player comes from. */
export type Source = { seat: Occupant } | { winnerOf: MatchId } | { loserOf: MatchId };

/** W: winners bracket, L: losers bracket, F: grand final. */
export type Side = 'W' | 'L' | 'F';

export interface Match {
  id: MatchId;
  side: Side;
  /** Column in its bracket, counted from 1. */
  round: number;
  slots: [Source, Source];
  /**
   * The grand final reset: only played if the losers-bracket champion wins
   * the first grand final, since the winners-bracket champion hasn't lost yet.
   */
  reset?: true;
}

export interface Result {
  match: MatchId;
  winner: PlayerId;
  loser: PlayerId;
  at: number;
}

export interface Bracket {
  matches: Match[];
  results: Result[];
}
