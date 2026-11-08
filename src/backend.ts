import type { Accounts } from './account';
import type { DeletedLeague } from './deletedLeagues';
import type { Reports } from './reports';
import type { LeagueRequests } from './requests';
import type { Store } from './store/store';

/** A league using the app, known by its code, such as tuesday-league. */
export interface League {
  code: string;
  /** The example league: anyone can try anything there, and nothing is saved. */
  example?: true;
  /**
   * Only the league key (and the owner) can change it; everyone else can only
   * look. Without it, as usual, anyone with the code runs the league. Set by
   * hand in Firebase for now (`restricted: true` on the league's document).
   */
  restricted?: true;
  /**
   * The hidden email of the league's Firebase user, whose password is the league
   * key. Without one, only the owner can change the league's results.
   */
  keyEmail?: string;
}

/**
 * Where the app keeps everything: the browser (browser-only version) or an
 * online service. Each league's players and tournaments are kept apart.
 */
export interface Backend {
  /** True if other devices see the same data. */
  readonly online: boolean;
  /** Who is signed in, before any league is chosen. */
  readonly accounts: Accounts;
  /** Problems people report, for the owner. */
  readonly reports: Reports;
  /** Requests for new leagues, for the owner. */
  readonly requests: LeagueRequests;
  /** The league with this code, or undefined if there is none (or it's deleted). */
  findLeague(code: string): Promise<League | undefined>;
  /**
   * Starts a new league, named after where it plays. Only the owner can; throws
   * if the code is taken.
   */
  createLeague(code: string, venue: string): Promise<League>;
  /**
   * Closes a league to everyone, keeping its data so it can be brought back
   * (see deletedLeagues.ts). This and the next three are only for the owner.
   */
  deleteLeague(code: string): Promise<void>;
  deletedLeagues(): Promise<DeletedLeague[]>;
  restoreLeague(code: string): Promise<void>;
  /** Removes a deleted league's players, tournaments and code for good. */
  removeLeague(code: string): Promise<void>;
  /** Where a league's players and tournaments are saved. */
  store(league: League): Store;
  /** Who is signed in, as far as this league is concerned. */
  accountsFor(league: League): Accounts;
}

/**
 * League codes: 3 to 30 lowercase letters and numbers, with dashes between
 * words, easy to type on a phone. Also checked in firestore.rules.
 */
export const CODE_PATTERN = /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/;

/** Forgives capitals, and spaces, dots or underscores between words: "Tuesday League" becomes tuesday-league. */
export function cleanCode(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/[\s._-]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function isCode(text: string): boolean {
  return CODE_PATTERN.test(text);
}

/** Says what's wrong with a code someone typed, or null if it's fine. */
export function codeProblem(code: string): string | null {
  return isCode(code) ? null : 'A league code is 3 to 30 letters and numbers, with dashes between words, like tuesday-league.';
}

export const CODE_TAKEN = 'There’s already a league with that code.';
export const CODE_DELETED = 'A deleted league still has that code. You can bring it back on the code page.';
export const NOT_DELETED = 'That league isn’t deleted.';
