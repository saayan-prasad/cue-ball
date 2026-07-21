import { doc, getDoc, runTransaction, serverTimestamp, type Firestore } from 'firebase/firestore';
import type { Accounts } from '../account';
import { CODE_TAKEN, codeProblem, isCode, type Backend, type Pub } from '../backend';
import { FirestoreStore } from '../store/firestore';
import type { Store } from '../store/store';
import type { Reports } from '../reports';
import type { FirebaseAccounts } from './accounts';
import { FirestoreReports } from './reports';

/** Each pub is a document groups/<code>, with its players and tournaments inside. */
export class FirebaseBackend implements Backend {
  readonly online = true;
  readonly reports: Reports;
  private stores = new Map<string, Store>();

  constructor(
    private db: Firestore,
    readonly accounts: FirebaseAccounts,
  ) {
    this.reports = new FirestoreReports(db);
  }

  async findPub(code: string): Promise<Pub | undefined> {
    if (!isCode(code)) return undefined;
    const snapshot = await getDoc(doc(this.db, 'groups', code));
    if (!snapshot.exists()) return undefined;
    const pubEmail = snapshot.get('pubEmail');
    return typeof pubEmail === 'string' && pubEmail ? { code, pubEmail } : { code };
  }

  async createPub(code: string, venue: string): Promise<Pub> {
    const problem = codeProblem(code);
    if (problem) throw new Error(problem);
    const ref = doc(this.db, 'groups', code);
    await runTransaction(this.db, async (transaction) => {
      if ((await transaction.get(ref)).exists()) throw new Error(CODE_TAKEN);
      transaction.set(ref, { venue, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
    });
    return { code };
  }

  store(pub: Pub): Store {
    // One store per pub, so its connection and copy are shared by every page.
    let store = this.stores.get(pub.code);
    if (!store) this.stores.set(pub.code, (store = new FirestoreStore(this.db, pub.code)));
    return store;
  }

  accountsFor(pub: Pub): Accounts {
    return this.accounts.forPub(pub.pubEmail);
  }
}
