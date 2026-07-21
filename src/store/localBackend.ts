import { LocalAccounts, type Accounts } from '../account';
import { CODE_TAKEN, codeProblem, isCode, type Backend, type Pub } from '../backend';
import { LocalReports, type Reports } from '../reports';
import { localKeys, LocalStore, PREFIX, type KeyValueStorage } from './local';
import type { Store } from './store';

const PUBS = PREFIX + 'pubs';

/** Everything in this browser. There are no logins, so whoever has the device is the owner. */
export class LocalBackend implements Backend {
  readonly online = false;
  readonly accounts: Accounts = new LocalAccounts();
  readonly reports: Reports;
  private stores = new Map<string, Store>();

  constructor(private storage: KeyValueStorage = localStorage) {
    this.reports = new LocalReports(storage);
  }

  async findPub(code: string): Promise<Pub | undefined> {
    return isCode(code) && this.pubs().includes(code) ? { code } : undefined;
  }

  async createPub(code: string, venue: string): Promise<Pub> {
    const problem = codeProblem(code);
    if (problem) throw new Error(problem);
    const pubs = this.pubs();
    if (pubs.includes(code)) throw new Error(CODE_TAKEN);
    if (pubs.length === 0) this.adoptOldData(code);
    this.storage.setItem(PUBS, JSON.stringify([...pubs, code]));
    const pub = { code };
    await this.store(pub).saveGroup({ venue });
    return pub;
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
