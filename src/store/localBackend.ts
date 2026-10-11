import { LocalAccounts, type Accounts } from '../account';
import { CODE_TAKEN, codeProblem, isCode, type Backend, type League } from '../backend';
import { LocalReports, type Reports } from '../reports';
import { LocalRequests, type LeagueRequests } from '../requests';
import { localKeys, LocalStore, PREFIX, type KeyValueStorage } from './local';
import type { Store } from './store';

const LEAGUES = PREFIX + 'leagues';

/** Everything in this browser. There are no logins, so whoever has the device is the owner. */
export class LocalBackend implements Backend {
  readonly online = false;
  readonly accounts: Accounts;
  readonly reports: Reports;
  readonly requests: LeagueRequests;
  private stores = new Map<string, Store>();

  constructor(private storage: KeyValueStorage = localStorage) {
    this.accounts = new LocalAccounts(storage);
    this.reports = new LocalReports(storage);
    this.requests = new LocalRequests(storage);
  }

  async findLeague(code: string): Promise<League | undefined> {
    return isCode(code) && this.leagues().includes(code) ? { code } : undefined;
  }

  async createLeague(code: string, venue: string): Promise<League> {
    const problem = codeProblem(code);
    if (problem) throw new Error(problem);
    const leagues = this.leagues();
    if (leagues.includes(code)) throw new Error(CODE_TAKEN);
    if (leagues.length === 0) this.adoptOldData(code);
    this.storage.setItem(LEAGUES, JSON.stringify([...leagues, code]));
    const league = { code };
    await this.store(league).saveGroup({ venue });
    return league;
  }

  store(league: League): Store {
    let store = this.stores.get(league.code);
    if (!store) this.stores.set(league.code, (store = new LocalStore(this.storage, league.code)));
    return store;
  }

  accountsFor(): Accounts {
    return this.accounts;
  }

  protected leagues(): string[] {
    try {
      return JSON.parse(this.storage.getItem(LEAGUES) ?? '[]') as string[];
    } catch {
      return [];
    }
  }

  /** Data saved before there were leagues becomes the first league's. */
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
