import type { Account, Accounts, Role } from './account';
import { CODE_TAKEN, type Backend, type League } from './backend';
import data from './example/league.json';
import type { Player, PlayerId } from './players';
import { LocalStore, memoryStorage } from './store/local';
import type { Group, Store, Unsubscribe } from './store/store';
import type { Tournament } from './tournament';

/** The code of the example league anyone can look around. */
export const EXAMPLE_CODE = 'example';
/** The code of the practice copy of it, where anything can be tried. */
export const PRACTICE_CODE = 'practice';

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

/**
 * The practice league: the example's data in memory, where everything
 * works but nothing is saved. Reloading the page, or `reset`, starts again.
 */
export class PracticeStore extends LocalStore {
  constructor() {
    super(memoryStorage());
    this.reset();
  }

  reset(): void {
    const example = data as unknown as ExampleData;
    this.write(this.keys.group, { venue: 'Practice league' });
    this.write(this.keys.players, example.players);
    this.write(this.keys.tournaments, example.tournaments);
  }
}

function fixedRole(role: Role): Accounts {
  return {
    current: (): Account => ({ role }),
    watch: (callback) => {
      callback({ role });
      return () => {};
    },
  };
}

/** In the example league everyone, the owner included, can only look. */
const lookOnly = fixedRole('viewer');
/** In the practice league everyone runs things, as with a league key. */
const runsIt = fixedRole('keyholder');

/** Codes the site keeps for itself. Also in firestore.rules. */
export const RESERVED_CODES = [EXAMPLE_CODE, PRACTICE_CODE];

/** Adds the example and practice leagues to a backend. They're part of the site, so they cost no reads. */
export function withExample(backend: Backend, practice = new PracticeStore()): Backend {
  const example: League = { code: EXAMPLE_CODE, example: true };
  const practiceLeague: League = { code: PRACTICE_CODE, practice: true };
  const store = new ExampleStore(backend.online);
  return {
    online: backend.online,
    accounts: backend.accounts,
    reports: backend.reports,
    requests: backend.requests,
    findLeague: (code) =>
      code === EXAMPLE_CODE ? Promise.resolve(example) : code === PRACTICE_CODE ? Promise.resolve(practiceLeague) : backend.findLeague(code),
    createLeague: (code, venue) =>
      RESERVED_CODES.includes(code) ? Promise.reject(new Error(CODE_TAKEN)) : backend.createLeague(code, venue),
    store: (league) => (league.example ? store : league.practice ? practice : backend.store(league)),
    accountsFor: (league) => (league.example ? lookOnly : league.practice ? runsIt : backend.accountsFor(league)),
  };
}
