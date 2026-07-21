import type { Accounts } from './account';
import type { Reports } from './reports';
import type { Store } from './store/store';

/** A pub using the app, known by its code, such as noiret_pool. */
export interface Pub {
  code: string;
  /**
   * The hidden email of the pub's Firebase user, whose password is the pub
   * key. Without one, only the owner can change the pub's results.
   */
  pubEmail?: string;
}

/**
 * Where the app keeps everything: the browser (browser-only version) or an
 * online service. Each pub's players and tournaments are kept apart.
 */
export interface Backend {
  /** True if other devices see the same data. */
  readonly online: boolean;
  /** Who is signed in, before any pub is chosen. */
  readonly accounts: Accounts;
  /** Problems people report, for the owner. */
  readonly reports: Reports;
  /** The pub with this code, or undefined if there is none. */
  findPub(code: string): Promise<Pub | undefined>;
  /**
   * Starts a new pub, named after where it plays. Only the owner can; throws
   * if the code is taken.
   */
  createPub(code: string, venue: string): Promise<Pub>;
  /** Where a pub's players and tournaments are saved. */
  store(pub: Pub): Store;
  /** Who is signed in, as far as this pub is concerned. */
  accountsFor(pub: Pub): Accounts;
}

/** Pub codes: 3 to 30 lowercase letters, digits and underscores. Also checked in firestore.rules. */
export const CODE_PATTERN = /^[a-z0-9_]{3,30}$/;

/** Forgives capitals and spaces: "Noiret Pool" becomes noiret_pool. */
export function cleanCode(text: string): string {
  return text.trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function isCode(text: string): boolean {
  return CODE_PATTERN.test(text);
}

/** Says what's wrong with a code someone typed, or null if it's fine. */
export function codeProblem(code: string): string | null {
  return isCode(code) ? null : 'A pub code is 3 to 30 letters, numbers or underscores, like noiret_pool.';
}

export const CODE_TAKEN = 'There’s already a pub with that code.';
