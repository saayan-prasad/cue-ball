import type { PlayerId } from '../players';

export type MatchId = string;

/** Where a slot's player comes from. */
export type Source = { seat: PlayerId } | { winnerOf: MatchId } | { loserOf: MatchId };

/** W: winners bracket, L: losers bracket, F: grand final. */
export type Side = 'W' | 'L' | 'F';

export interface Match {
  id: MatchId;
  /** Shown to people: "Match 7", "Loser of match 7". */
  number: number;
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

/**
 * A player who arrived late and went straight into the losers bracket. They
 * join the players who lose in winners-bracket round `round`.
 */
export interface LateLoser {
  player: PlayerId;
  round: number;
}

export interface Bracket {
  matches: Match[];
  results: Result[];
  /** Players who left early: they lose every game they haven't played. */
  withdrawn?: PlayerId[];
}
