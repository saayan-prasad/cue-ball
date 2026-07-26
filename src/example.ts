import type { Account, Accounts } from './account';
import { CODE_TAKEN, type Backend, type League } from './backend';
import data from './example/league.json';
import type { Player, PlayerId } from './players';
import type { Group, Store, Unsubscribe } from './store/store';
import type { Tournament } from './tournament';

/** The code of the example league anyone can look around. */
export const EXAMPLE_CODE = 'example';

/** What src/example/league.json holds (made by `npm run make:example`). */
export interface ExampleData {
  venue: string;
  players: Player[];
  tournaments: Tournament[];
}

const NOTHING_CHANGES = 'This is an example league, so nothing in it can be changed.';
const refuse = async (): Promise<never> => {
  throw new Error(NOTHING_CHANGES);
};

/** The example league's data, which only ever looks. */
export class ExampleStore implements Store {
  readonly online: boolean;
  private example = data as unknown as ExampleData;

  constructor(online = false) {
    this.online = online;
  }

  watchGroup(callback: (group: Group) => void): Unsubscribe {
    callback({ venue: this.example.venue });
    return () => {};
  }

  async players(): Promise<Player[]> {
    return this.example.players;
  }

  watchPlayers(callback: (players: Player[]) => void): Unsubscribe {
    callback(this.example.players);
    return () => {};
  }

  async tournaments(): Promise<Tournament[]> {
    return this.example.tournaments;
  }

  async tournament(id: string): Promise<Tournament | undefined> {
    return this.example.tournaments.find((t) => t.id === id);
  }

  watchTournaments(callback: (tournaments: Tournament[]) => void): Unsubscribe {
    callback(this.example.tournaments);
    return () => {};
  }

  watchTournament(id: string, callback: (tournament: Tournament | undefined) => void): Unsubscribe {
    callback(this.example.tournaments.find((t) => t.id === id));
    return () => {};
  }

  saveGroup = refuse;
  savePlayer = refuse;
  deletePlayer = (_id: PlayerId) => refuse();
  saveTournament = refuse;
  updateTournament = refuse;
  deleteTournament = refuse;
}

/** In the example league everyone, the owner included, can only look. */
const lookOnly: Accounts = {
  current: (): Account => ({ role: 'viewer' }),
  watch: (callback) => {
    callback({ role: 'viewer' });
    return () => {};
  },
};

/** Adds the example league to a backend. It's part of the site, so it costs no reads. */
export function withExample(backend: Backend): Backend {
  const example: League = { code: EXAMPLE_CODE, example: true };
  const store = new ExampleStore(backend.online);
  return {
    online: backend.online,
    accounts: backend.accounts,
    reports: backend.reports,
    findLeague: (code) => (code === EXAMPLE_CODE ? Promise.resolve(example) : backend.findLeague(code)),
    createLeague: (code, venue) => (code === EXAMPLE_CODE ? Promise.reject(new Error(CODE_TAKEN)) : backend.createLeague(code, venue)),
    store: (league) => (league.example ? store : backend.store(league)),
    accountsFor: (league) => (league.example ? lookOnly : backend.accountsFor(league)),
  };
}
