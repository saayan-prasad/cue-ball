import {
  EmailAuthProvider, onAuthStateChanged, reauthenticateWithCredential, sendPasswordResetEmail, signInWithEmailAndPassword,
  signOut, updatePassword, type Auth, type User,
} from 'firebase/auth';
import { MIN_KEY_LENGTH, type Account, type Accounts, type Role, type SignIn } from '../account';
import { OWNER_UID } from '../config';
import type { Unsubscribe } from '../store/store';

/**
 * The owner is known by their Firebase user id. A league with a league key has a
 * Firebase user of its own, whose email nobody sees: whoever signs in as that
 * user runs that league.
 */
/** `open`: a league anyone with the code can run (not restricted). */
export function roleOf(user: { uid: string; email: string | null } | null, keyEmail?: string, open = false): Role {
  if (user?.uid === OWNER_UID) return 'owner';
  if (user && keyEmail && user.email === keyEmail) return 'keyholder';
  return open ? 'member' : 'viewer';
}

/** Turns Firebase's error codes into something to tell a person. */
export function signInProblem(error: unknown, what: 'key' | 'password'): Error {
  const code = (error as { code?: string }).code ?? '';
  if (/invalid-credential|wrong-password|user-not-found|invalid-email|invalid-login/.test(code)) {
    return new Error(what === 'key' ? 'That league key isn’t right.' : 'That email or password isn’t right.');
  }
  if (code.includes('too-many-requests')) return new Error('Too many tries. Wait a few minutes and try again.');
  if (code.includes('network-request-failed')) return new Error('No connection. Check the internet and try again.');
  if (code.includes('weak-password')) return new Error(`Use at least ${MIN_KEY_LENGTH} characters.`);
  return new Error('Something went wrong. Try again.');
}

async function attempt(what: 'key' | 'password', run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (e) {
    throw signInProblem(e, what);
  }
}

/**
 * Firebase logins. A phone stays signed in until someone signs out. This
 * object is the view outside any league, where only the owner counts;
 * `forLeague` gives a league's view.
 */
export class FirebaseAccounts implements Accounts {
  private user: User | null;
  private watchers = new Set<() => void>();
  private views = new Map<string, Accounts>();
  readonly signIn: SignIn;

  constructor(private auth: Auth) {
    this.user = auth.currentUser;
    onAuthStateChanged(auth, (user) => {
      this.user = user;
      for (const watcher of this.watchers) watcher();
    });
    this.signIn = this.signInFor(undefined);
  }

  current(): Account {
    return { role: roleOf(this.user) };
  }

  watch(callback: (account: Account) => void): Unsubscribe {
    return this.watchRole(undefined, callback);
  }

  /**
   * Who is signed in as far as one league is concerned. A league without a
   * league key has no league sign-in; in an open one, everyone is a member.
   */
  forLeague(keyEmail: string | undefined, open = false): Accounts {
    const key = `${keyEmail ?? ''}|${open}`;
    let view = this.views.get(key);
    if (!view) {
      view = {
        current: () => ({ role: roleOf(this.user, keyEmail, open) }),
        watch: (callback) => this.watchRole(keyEmail, callback, open),
        signIn: this.signInFor(keyEmail),
      };
      this.views.set(key, view);
    }
    return view;
  }

  private watchRole(keyEmail: string | undefined, callback: (account: Account) => void, open = false): Unsubscribe {
    const run = () => callback({ role: roleOf(this.user, keyEmail, open) });
    this.watchers.add(run);
    run();
    return () => this.watchers.delete(run);
  }

  private signInFor(keyEmail: string | undefined): SignIn {
    const auth = this.auth;
    return {
      withLeagueKey: keyEmail ? (key) => attempt('key', () => signInWithEmailAndPassword(auth, keyEmail, key.trim())) : undefined,
      asOwner: (email, password) => attempt('password', () => signInWithEmailAndPassword(auth, email.trim(), password)),
      // Firebase doesn't say whether the email has an account, so neither do we.
      resetPassword: (email) => attempt('password', () => sendPasswordResetEmail(auth, email.trim())),
      changeLeagueKey: keyEmail
        ? async (current, next) => {
            const user = auth.currentUser;
            if (!user || roleOf(user, keyEmail) !== 'keyholder') throw new Error('Sign in with the league key first.');
            await attempt('key', async () => {
              await reauthenticateWithCredential(user, EmailAuthProvider.credential(keyEmail, current.trim()));
              await updatePassword(user, next.trim());
            });
          }
        : undefined,
      signOut: () => signOut(auth),
    };
  }
}
