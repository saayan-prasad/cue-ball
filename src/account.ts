import type { Unsubscribe } from './store/store';

/**
 * viewer: anyone with a link, can only look; pub: the pub's shared login,
 * runs tournaments; owner: can also unlock finished tournaments at any time.
 */
export type Role = 'viewer' | 'pub' | 'owner';

export interface Account {
  role: Role;
}

/**
 * Who is using the app. The browser-only version has no logins, so whoever
 * has the device is the owner; an online backend will sign people in.
 */
export interface Accounts {
  current(): Account;
  watch(callback: (account: Account) => void): Unsubscribe;
}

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
