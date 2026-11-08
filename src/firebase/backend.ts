import {
  collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, runTransaction, serverTimestamp, Timestamp, updateDoc,
  where, writeBatch, type DocumentSnapshot, type Firestore,
} from 'firebase/firestore';
import type { Accounts } from '../account';
import { CODE_DELETED, CODE_TAKEN, codeProblem, isCode, NOT_DELETED, type Backend, type League } from '../backend';
import type { DeletedLeague } from '../deletedLeagues';
import { copyKey, FirestoreStore } from '../store/firestore';
import type { KeyValueStorage } from '../store/local';
import type { Store } from '../store/store';
import type { Reports } from '../reports';
import type { FirebaseAccounts } from './accounts';
import { FirestoreReports } from './reports';
import { FirestoreRequests } from './requests';
import type { LeagueRequests } from '../requests';

/** The most changes Firestore takes in one go. */
const MAX_BATCH = 500;

function isDeleted(league: DocumentSnapshot): boolean {
  return league.get('deletedAt') instanceof Timestamp;
}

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
    if (!snapshot.exists() || isDeleted(snapshot)) {
      this.forget(code);
      return undefined;
    }
    this.checkCopy(code, snapshot);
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
      const snapshot = await transaction.get(ref);
      if (snapshot.exists()) throw new Error(isDeleted(snapshot) ? CODE_DELETED : CODE_TAKEN);
      transaction.set(ref, { venue, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    });
    return { code };
  }

  async deleteLeague(code: string): Promise<void> {
    await updateDoc(doc(this.db, 'groups', code), { deletedAt: serverTimestamp(), updatedAt: serverTimestamp() });
  }

  async deletedLeagues(): Promise<DeletedLeague[]> {
    const found = await getDocs(query(collection(this.db, 'groups'), where('deletedAt', '>', Timestamp.fromMillis(0))));
    return found.docs.map((d) => ({
      code: d.id,
      venue: String(d.get('venue') ?? ''),
      deletedAt: (d.get('deletedAt') as Timestamp).toMillis(),
    }));
  }

  async restoreLeague(code: string): Promise<void> {
    const ref = doc(this.db, 'groups', code);
    await runTransaction(this.db, async (transaction) => {
      if (!isDeleted(await transaction.get(ref))) throw new Error(NOT_DELETED);
      transaction.update(ref, { deletedAt: deleteField(), updatedAt: serverTimestamp() });
    });
  }

  async removeLeague(code: string): Promise<void> {
    const ref = doc(this.db, 'groups', code);
    if (!isDeleted(await getDoc(ref))) throw new Error(NOT_DELETED);
    for (const kind of ['players', 'tournaments']) {
      const { docs } = await getDocs(collection(ref, kind));
      for (let i = 0; i < docs.length; i += MAX_BATCH) {
        const batch = writeBatch(this.db);
        for (const d of docs.slice(i, i + MAX_BATCH)) batch.delete(d.ref);
        await batch.commit();
      }
    }
    // Last, so that if this stops halfway the league is still listed and is finished next time.
    await deleteDoc(ref);
    this.forget(code);
  }

  /**
   * A code can be used again once its deleted league is gone. A phone that
   * last opened the old one must not mix its copy into the new one, so each
   * copy is marked with when its league was created.
   */
  private checkCopy(code: string, league: DocumentSnapshot): void {
    const createdAt: unknown = league.get('createdAt');
    const created = createdAt instanceof Timestamp ? String(createdAt.toMillis()) : '';
    const key = copyKey(this.db, code, 'created');
    const before = this.storage.getItem(key);
    if (before !== null && before !== created) this.forget(code);
    try {
      this.storage.setItem(key, created);
    } catch {
      // Out of space: then there is no copy to check either.
    }
  }

  /** Drops this device's copy of a league that is gone, or closed until it's brought back. */
  private forget(code: string): void {
    this.stores.delete(code);
    for (const name of ['players', 'tournaments', 'created']) this.storage.removeItem(copyKey(this.db, code, name));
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
