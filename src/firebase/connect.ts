import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import type { AppContext } from '../app';
import { FIREBASE, GROUP_ID } from '../config';
import { FirestoreStore } from '../store/firestore';
import { FirebaseAccounts } from './accounts';

/** Connects to the live Firebase project. */
export async function connect(): Promise<AppContext> {
  const app = initializeApp(FIREBASE);
  // Optional fields left out of a tournament are simply not saved.
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  const auth = getAuth(app);
  // Know who is signed in before drawing anything, so pages don't flicker.
  await auth.authStateReady();
  return { store: new FirestoreStore(db, GROUP_ID), accounts: new FirebaseAccounts(auth) };
}
