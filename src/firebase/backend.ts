import { doc, getDoc, type Firestore } from 'firebase/firestore';
import type { Accounts } from '../account';
import { isCode, type Backend, type Pub } from '../backend';
import { FirestoreStore } from '../store/firestore';
import type { Store } from '../store/store';
import type { FirebaseAccounts } from './accounts';

/** Each pub is a document groups/<code>, with its players and tournaments inside. */
export class FirebaseBackend implements Backend {
  readonly online = true;
  private stores = new Map<string, Store>();

  constructor(
    private db: Firestore,
    readonly accounts: FirebaseAccounts,
  ) {}

  async findPub(code: string): Promise<Pub | undefined> {
    if (!isCode(code)) return undefined;
    const snapshot = await getDoc(doc(this.db, 'groups', code));
    return snapshot.exists() ? { code } : undefined;
  }

  store(pub: Pub): Store {
    // One store per pub, so its connection and copy are shared by every page.
    let store = this.stores.get(pub.code);
    if (!store) this.stores.set(pub.code, (store = new FirestoreStore(this.db, pub.code)));
    return store;
  }

  accountsFor(): Accounts {
    return this.accounts;
  }
}
