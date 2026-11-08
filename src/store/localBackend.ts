import { LocalAccounts, type Accounts } from '../account';
import { CODE_DELETED, CODE_TAKEN, codeProblem, isCode, NOT_DELETED, type Backend, type League } from '../backend';
import type { DeletedLeague } from '../deletedLeagues';
import { LocalReports, type Reports } from '../reports';
import { LocalRequests, type LeagueRequests } from '../requests';
import { localKeys, LocalStore, PREFIX, type KeyValueStorage } from './local';
import type { Group, Store } from './store';

const LEAGUES = PREFIX + 'leagues';

/** Everything in this browser. There are no logins, so whoever has the device is the owner. */
export class LocalBackend implements Backend {
  readonly online = false;
  readonly accounts: Accounts = new LocalAccounts();
  readonly reports: Reports;
  readonly requests: LeagueRequests;
  private stores = new Map<string, Store>();

  constructor(private storage: KeyValueStorage = localStorage) {
    this.reports = new LocalReports(storage);
    this.requests = new LocalRequests(storage);
  }

  async findLeague(code: string): Promise<League | undefined> {
    const open = isCode(code) && this.leagues().includes(code) && this.group(code).deletedAt === undefined;
    return open ? { code } : undefined;
  }

  async createLeague(code: string, venue: string): Promise<League> {
    const problem = codeProblem(code);
    if (problem) throw new Error(problem);
    const leagues = this.leagues();
    if (leagues.includes(code)) throw new Error(this.group(code).deletedAt === undefined ? CODE_TAKEN : CODE_DELETED);
    if (leagues.length === 0) this.adoptOldData(code);
    this.storage.setItem(LEAGUES, JSON.stringify([...leagues, code]));
    const league = { code };
    await this.store(league).saveGroup({ venue });
    return league;
  }

  async deleteLeague(code: string): Promise<void> {
    await this.store({ code }).saveGroup({ ...this.group(code), deletedAt: Date.now() });
  }

  async deletedLeagues(): Promise<DeletedLeague[]> {
    return this.leagues().flatMap((code) => {
      const { venue, deletedAt } = this.group(code);
      return deletedAt === undefined ? [] : [{ code, venue, deletedAt }];
    });
  }

  async restoreLeague(code: string): Promise<void> {
    const { deletedAt, ...group } = this.group(code);
    if (deletedAt === undefined) throw new Error(NOT_DELETED);
    await this.store({ code }).saveGroup(group);
  }

  async removeLeague(code: string): Promise<void> {
    if (this.group(code).deletedAt === undefined) throw new Error(NOT_DELETED);
    for (const key of Object.values(localKeys(code))) this.storage.removeItem(key);
    this.storage.setItem(LEAGUES, JSON.stringify(this.leagues().filter((c) => c !== code)));
    this.stores.delete(code);
  }

  store(league: League): Store {
    let store = this.stores.get(league.code);
    if (!store) this.stores.set(league.code, (store = new LocalStore(this.storage, league.code)));
    return store;
  }

  accountsFor(): Accounts {
    return this.accounts;
  }

  private group(code: string): Group {
    try {
      return (JSON.parse(this.storage.getItem(localKeys(code).group) ?? 'null') as Group | null) ?? { venue: '' };
    } catch {
      return { venue: '' };
    }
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
