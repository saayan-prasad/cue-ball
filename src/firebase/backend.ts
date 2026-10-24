import { doc, getDoc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import type { Accounts } from '../account';
import { CODE_TAKEN, codeProblem, isCode, type Backend, type League } from '../backend';
import { FirestoreStore } from '../store/firestore';
import type { KeyValueStorage } from '../store/local';
import type { Store } from '../store/store';
import type { Reports } from '../reports';
import type { FirebaseAccounts } from './accounts';
import { FirestoreReports } from './reports';
import { FirestoreRequests } from './requests';
import type { LeagueRequests } from '../requests';

/** Each league is a document groups/<code>, with its players and tournaments inside. */
export class FirebaseBackend implements Backend {
  readonly online = true;
  readonly reports: Reports;
  readonly requests: LeagueRequests;
  private stores = new Map<string, Store>();

  /** `storage` keeps each phone's copy of its leagues: the browser's, except in tests. */
  constructor(
    private db: Firestore,
    readonly accounts: FirebaseAccounts,
    private storage: KeyValueStorage = localStorage,
  ) {
    this.reports = new FirestoreReports(db);
    this.requests = new FirestoreRequests(db);
  }

  async findLeague(code: string): Promise<League | undefined> {
    if (!isCode(code)) return undefined;
    const snapshot = await getDoc(doc(this.db, 'groups', code));
    if (!snapshot.exists()) return undefined;
    const keyEmail = snapshot.get('keyEmail');
    return {
      code,
      ...(typeof keyEmail === 'string' && keyEmail ? { keyEmail } : {}),
      ...(snapshot.get('restricted') === true ? { restricted: true as const } : {}),
    };
  }

  async createLeague(code: string, venue: string): Promise<League> {
    const problem = codeProblem(code);
    if (problem) throw new Error(problem);
    const ref = doc(this.db, 'groups', code);
    await runTransaction(this.db, async (transaction) => {
      if ((await transaction.get(ref)).exists()) throw new Error(CODE_TAKEN);
      transaction.set(ref, { venue, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    });
    return { code };
  }

  store(league: League): Store {
    // One store per league, so its connection and copy are shared by every page.
    let store = this.stores.get(league.code);
    if (!store) this.stores.set(league.code, (store = new FirestoreStore(this.db, league.code, this.storage)));
    return store;
  }

  accountsFor(league: League): Accounts {
    return this.accounts.forLeague(league.keyEmail, !league.restricted);
  }
}
