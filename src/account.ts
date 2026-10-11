import type { KeyValueStorage } from './store/local';
import type { Unsubscribe } from './store/store';

/**
 * viewer: anyone with a link, can only look; league: whoever has the league key,
 * runs tournaments; owner: can also unlock finished tournaments at any time.
 */
export type Role = 'viewer' | 'keyholder' | 'owner';

export interface Account {
  role: Role;
}

/** Ways to sign in and out, for a backend that has logins. */
export interface SignIn {
  /**
   * Signs in as the league, with the key the league shares with whoever runs the
   * night. Missing for a league that has no league key.
   */
  withLeagueKey?(key: string): Promise<void>;
  asOwner(email: string, password: string): Promise<void>;
  /** Emails the owner a link to choose a new password. */
  resetPassword(email: string): Promise<void>;
  /** Only while signed in as the league: other phones will need the new key. */
  changeLeagueKey?(current: string, next: string): Promise<void>;
  signOut(): Promise<void>;
}

/** Who is using the app. */
export interface Accounts {
  current(): Account;
  watch(callback: (account: Account) => void): Unsubscribe;
  /** Missing where there are no logins. */
  readonly signIn?: SignIn;
  /**
   * For trying the browser-only version: see it as someone else would.
   * Missing where there are real logins.
   */
  lookAs?(role: Role): void;
}

const LOOK_AS = 'cue-ball:look-as';

/**
 * The browser-only version has no logins, so whoever has the device is the
 * owner, unless they choose to look at it as someone else (a viewer).
 */
export class LocalAccounts implements Accounts {
  private watchers = new Set<(account: Account) => void>();

  constructor(private storage: KeyValueStorage = localStorage) {}

  current(): Account {
    return { role: this.storage.getItem(LOOK_AS) === 'viewer' ? 'viewer' : 'owner' };
  }

  watch(callback: (account: Account) => void): Unsubscribe {
    this.watchers.add(callback);
    callback(this.current());
    return () => this.watchers.delete(callback);
  }

  lookAs(role: Role): void {
    if (role === 'viewer') this.storage.setItem(LOOK_AS, 'viewer');
    else this.storage.removeItem(LOOK_AS);
    for (const watcher of this.watchers) watcher(this.current());
  }
}

export function canEdit(account: Account): boolean {
  return account.role !== 'viewer';
}

/** League keys are passwords, which Firebase requires to be at least this long. */
export const MIN_KEY_LENGTH = 6;
