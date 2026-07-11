import {
  EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail, signInWithEmailAndPassword,
  signOut, updatePassword, type Auth,
} from 'firebase/auth';
import { MIN_KEY_LENGTH, type Account, type Accounts, type Role, type SignIn } from '../account';
import { OWNER_UID, PUB_EMAIL } from '../config';
import type { Unsubscribe } from '../store/store';

/** The owner is known by their Firebase user id, the pub by its hidden email. */
export function roleOf(user: { uid: string; email: string | null } | null): Role {
  if (!user) return 'viewer';
  if (user.uid === OWNER_UID) return 'owner';
  if (user.email === PUB_EMAIL) return 'pub';
  return 'viewer';
}

/** Turns Firebase's error codes into something to tell a person. */
export function signInProblem(error: unknown, what: 'key' | 'password'): Error {
  const code = (error as { code?: string }).code ?? '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(code)) {
    return new Error(what === 'key' ? 'That pub key isn’t right.' : 'That email or password isn’t right.');
  }
  if (code.includes('too-many-requests')) return new Error('Too many tries. Wait a few minutes and try again.');
  if (code.includes('network-request-failed')) return new Error('No connection. Check the internet and try again.');
  if (code.includes('weak-password')) return new Error(`Use at least ${MIN_KEY_LENGTH} characters.`);
  return new Error('Something went wrong. Try again.');
}

/** Firebase logins. A phone stays signed in until someone signs out. */
export class FirebaseAccounts implements Accounts {
  private account: Account = { role: 'viewer' };
  private watchers = new Set<(account: Account) => void>();
  readonly signIn: SignIn;

  constructor(auth: Auth) {
    onAuthStateChanged(auth, (user) => {
      const role = roleOf(user);
      if (role === this.account.role) return;
      this.account = { role };
      for (const watcher of this.watchers) watcher(this.account);
    });
    const attempt = async (what: 'key' | 'password', run: () => Promise<unknown>) => {
      try {
        await run();
      } catch (e) {
        throw signInProblem(e, what);
      }
    };
    this.signIn = {
      withPubKey: (key) => attempt('key', () => signInWithEmailAndPassword(auth, PUB_EMAIL, key.trim())),
      asOwner: (email, password) => attempt('password', () => signInWithEmailAndPassword(auth, email.trim(), password)),
      // Firebase doesn't say whether the email has an account, so neither do we.
      resetPassword: (email) => attempt('password', () => sendPasswordResetEmail(auth, email.trim())),
      changePubKey: (current, next) =>
        attempt('key', async () => {
          const user = auth.currentUser;
          if (!user || roleOf(user) !== 'pub') throw new Error('Sign in with the pub key first.');
          await reauthenticateWithCredential(user, EmailAuthProvider.credential(PUB_EMAIL, current.trim()));
          await updatePassword(user, next.trim());
        }),
      signOut: () => signOut(auth),
    };
  }

  current(): Account {
    return this.account;
  }

  watch(callback: (account: Account) => void): Unsubscribe {
    this.watchers.add(callback);
    callback(this.account);
    return () => this.watchers.delete(callback);
  }
}
