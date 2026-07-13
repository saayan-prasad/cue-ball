import { LocalAccounts, type Accounts } from '../account';
import { isCode, type Backend, type Pub } from '../backend';
import { localKeys, LocalStore, PREFIX, type KeyValueStorage } from './local';
import type { Store } from './store';

const PUBS = PREFIX + 'pubs';

/** Everything in this browser. There are no logins, so whoever has the device is the owner. */
export class LocalBackend implements Backend {
  readonly online = false;
  readonly accounts: Accounts = new LocalAccounts();
  private stores = new Map<string, Store>();

  constructor(private storage: KeyValueStorage = localStorage) {}

  async findPub(code: string): Promise<Pub | undefined> {
    if (!isCode(code)) return undefined;
    // In the browser-only version, opening a pub's address is enough to start it.
    const pubs = this.pubs();
    if (!pubs.includes(code)) {
      if (pubs.length === 0) this.adoptOldData(code);
      this.storage.setItem(PUBS, JSON.stringify([...pubs, code]));
    }
    return { code };
  }

  store(pub: Pub): Store {
    let store = this.stores.get(pub.code);
    if (!store) this.stores.set(pub.code, (store = new LocalStore(this.storage, pub.code)));
    return store;
  }

  accountsFor(): Accounts {
    return this.accounts;
  }

  protected pubs(): string[] {
    try {
      return JSON.parse(this.storage.getItem(PUBS) ?? '[]') as string[];
    } catch {
      return [];
    }
  }

  /** Data saved before there were pubs becomes the first pub's. */
  protected adoptOldData(code: string): void {
    const from = localKeys();
    const to = localKeys(code);
    for (const kind of ['players', 'tournaments', 'group'] as const) {
      const value = this.storage.getItem(from[kind]);
      if (value === null) continue;
      this.storage.setItem(to[kind], value);
      this.storage.removeItem(from[kind]);
    }
  }
}
