import {
  collection, deleteDoc, doc, onSnapshot, orderBy, query, runTransaction, serverTimestamp, Timestamp, updateDoc,
  type Firestore,
} from 'firebase/firestore';
import { newId } from '../ids';
import { cleanRequest, DAY, DAY_FULL, PER_DAY, type LeagueRequest, type LeagueRequests, type NewRequest } from '../requests';
import type { Unsubscribe } from '../store/store';

/**
 * League requests in Firestore, at requests/<id>. Each day's are counted in
 * limits/requests-<day>, and the security rules refuse more than 100 a day.
 */
export class FirestoreRequests implements LeagueRequests {
  constructor(private db: Firestore) {}

  async send(request: NewRequest): Promise<void> {
    const day = Math.floor(Date.now() / DAY);
    const counter = doc(this.db, 'limits', `requests-${day}`);
    const id = newId();
    await runTransaction(this.db, async (transaction) => {
      const counted = await transaction.get(counter);
      const count = counted.exists() ? Number(counted.get('count')) : 0;
      if (count >= PER_DAY) throw new Error(DAY_FULL);
      transaction.set(counter, { count: count + 1 });
      transaction.set(doc(this.db, 'requests', id), { ...cleanRequest(request), id, day, done: false, createdAt: serverTimestamp() });
    });
  }

  watch(callback: (requests: LeagueRequest[]) => void): Unsubscribe {
    return onSnapshot(
      query(collection(this.db, 'requests'), orderBy('createdAt', 'desc')),
      (snapshot) =>
        callback(
          snapshot.docs.map((d) => {
            const at = d.get('createdAt');
            return { ...(d.data() as LeagueRequest), createdAt: at instanceof Timestamp ? at.toMillis() : Date.now() };
          }),
        ),
      (error) => {
        console.error(error);
        callback([]);
      },
    );
  }

  async setDone(id: string, done: boolean): Promise<void> {
    await updateDoc(doc(this.db, 'requests', id), { done });
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'requests', id));
  }
}
