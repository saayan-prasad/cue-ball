import type { Accounts } from './account';
import type { Store } from './store/store';

/** A pub using the app, known by its code, such as noiret_pool. */
export interface Pub {
  code: string;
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
  /** The pub with this code, or undefined if there is none. */
  findPub(code: string): Promise<Pub | undefined>;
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
