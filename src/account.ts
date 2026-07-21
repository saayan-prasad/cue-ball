import type { Unsubscribe } from './store/store';

/**
 * viewer: anyone with a link, can only look; pub: whoever has the pub key,
 * runs tournaments; owner: can also unlock finished tournaments at any time.
 */
export type Role = 'viewer' | 'pub' | 'owner';

export interface Account {
  role: Role;
}

/** Ways to sign in and out, for a backend that has logins. */
export interface SignIn {
  /**
   * Signs in as the pub, with the key the pub shares with whoever runs the
   * night. Missing for a pub that has no pub key.
   */
  withPubKey?(key: string): Promise<void>;
  asOwner(email: string, password: string): Promise<void>;
  /** Emails the owner a link to choose a new password. */
  resetPassword(email: string): Promise<void>;
  /** Only while signed in as the pub: other phones will need the new key. */
  changePubKey?(current: string, next: string): Promise<void>;
  signOut(): Promise<void>;
}

/** Who is using the app. */
export interface Accounts {
  current(): Account;
  watch(callback: (account: Account) => void): Unsubscribe;
  /** Missing where there are no logins. */
  readonly signIn?: SignIn;
}

/**
 * The browser-only version has no logins, so whoever has the device is the
 * owner.
 */
export class LocalAccounts implements Accounts {
  current(): Account {
    return { role: 'owner' };
  }

  watch(callback: (account: Account) => void): Unsubscribe {
    callback(this.current());
    return () => {};
  }
}

export function canEdit(account: Account): boolean {
  return account.role !== 'viewer';
}

/** Pub keys are passwords, which Firebase requires to be at least this long. */
export const MIN_KEY_LENGTH = 6;
