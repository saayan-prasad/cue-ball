import type { Account, Accounts } from './account';
import { CODE_TAKEN, type Backend, type League } from './backend';
import data from './example/league.json';
import type { Player } from './players';
import { LocalStore, memoryStorage } from './store/local';
import type { Tournament } from './tournament';

/** The code of the example league, where anyone can look around and try anything. */
export const EXAMPLE_CODE = 'example';

/** What src/example/league.json holds (made by `npm run make:example`). */
export interface ExampleData {
  venue: string;
  players: Player[];
  tournaments: Tournament[];
}

/**
 * The example league's data, in memory: everything works, but nothing is
 * saved. Reloading the page, or `reset`, starts it again.
 */
export class ExampleStore extends LocalStore {
  /**
   * Like the rest of the site: on the real site, links to it work anywhere
   * (opening the example as it was), and it doesn't say it's saved on this
   * device only.
   */
  override readonly online: boolean;

  constructor(online = false) {
    super(memoryStorage());
    this.online = online;
    this.reset();
  }

  reset(): void {
    const example = data as unknown as ExampleData;
    this.write(this.keys.group, { venue: example.venue });
    this.write(this.keys.players, example.players);
    this.write(this.keys.tournaments, example.tournaments);
  }
}

/** In the example league everyone is a member, as in a real league. */
const runsIt: Accounts = {
  current: (): Account => ({ role: 'member' }),
  watch: (callback) => {
    callback({ role: 'member' });
    return () => {};
  },
};

/**
 * Codes the site keeps for itself. "practice" was briefly a second example
 * league. Also in firestore.rules.
 */
export const RESERVED_CODES = [EXAMPLE_CODE, 'practice'];

/** Adds the example league to a backend. It's part of the site, so it costs no reads. */
export function withExample(backend: Backend, store = new ExampleStore()): Backend {
  const example: League = { code: EXAMPLE_CODE, example: true };
  return {
    online: backend.online,
    accounts: backend.accounts,
    reports: backend.reports,
    requests: backend.requests,
    findLeague: (code) => (code === EXAMPLE_CODE ? Promise.resolve(example) : backend.findLeague(code)),
    createLeague: (code, venue) =>
      RESERVED_CODES.includes(code) ? Promise.reject(new Error(CODE_TAKEN)) : backend.createLeague(code, venue),
    deleteLeague: (code) => backend.deleteLeague(code),
    deletedLeagues: () => backend.deletedLeagues(),
    restoreLeague: (code) => backend.restoreLeague(code),
    removeLeague: (code) => backend.removeLeague(code),
    store: (league) => (league.example ? store : backend.store(league)),
    accountsFor: (league) => (league.example ? runsIt : backend.accountsFor(league)),
  };
}
