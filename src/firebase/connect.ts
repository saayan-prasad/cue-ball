import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import type { Backend } from '../backend';
import { FIREBASE } from '../config';
import { FirebaseAccounts } from './accounts';
import { FirebaseBackend } from './backend';

/** Connects to the live Firebase project. */
export async function connect(): Promise<Backend> {
  const app = initializeApp(FIREBASE);
  // Optional fields left out of a tournament are simply not saved.
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  const auth = getAuth(app);
  // Know who is signed in before drawing anything, so pages don't flicker.
  await auth.authStateReady();
  return new FirebaseBackend(db, new FirebaseAccounts(auth));
}
