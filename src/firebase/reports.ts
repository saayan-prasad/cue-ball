import {
  collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, setDoc, Timestamp, updateDoc, type Firestore,
} from 'firebase/firestore';
import { newId } from '../ids';
import { cleanReport, type NewReport, type Report, type Reports } from '../reports';
import type { Unsubscribe } from '../store/store';

/** Reports in Firestore, at reports/<id>: anyone can add one, only the owner can read them. */
export class FirestoreReports implements Reports {
  constructor(private db: Firestore) {}

  async send(report: NewReport): Promise<void> {
    const id = newId();
    await setDoc(doc(this.db, 'reports', id), { ...cleanReport(report), id, done: false, createdAt: serverTimestamp() });
  }

  watch(callback: (reports: Report[]) => void): Unsubscribe {
    return onSnapshot(
      query(collection(this.db, 'reports'), orderBy('createdAt', 'desc')),
      (snapshot) =>
        callback(
          snapshot.docs.map((d) => {
            const at = d.get('createdAt');
            return { ...(d.data() as Report), createdAt: at instanceof Timestamp ? at.toMillis() : Date.now() };
          }),
        ),
      (error) => {
        console.error(error);
        callback([]);
      },
    );
  }

  async setDone(id: string, done: boolean): Promise<void> {
    await updateDoc(doc(this.db, 'reports', id), { done });
  }

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(this.db, 'reports', id));
  }
}
