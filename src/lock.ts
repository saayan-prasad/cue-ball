import type { Account } from './account';
import { champion, resolve } from './bracket/resolve';
import { killerState } from './killer';
import { isKiller, type Tournament } from './tournament';

/** How long after finishing a tournament the league can still unlock it. */
export const UNLOCK_WINDOW = 24 * 60 * 60 * 1000;

export function isFinished(tournament: Tournament): boolean {
  if (isKiller(tournament)) return killerState(tournament).winner !== undefined;
  return champion(resolve(tournament.bracket)) !== undefined;
}

/**
 * Keeps `endedAt` right after a change: set when the winner has just been
 * decided, kept while there still is one, and taken away once there isn't
 * (the last result was undone).
 */
export function markEnd<T extends Tournament>(tournament: T, now = Date.now()): T {
  if (isFinished(tournament)) return tournament.endedAt === undefined ? { ...tournament, endedAt: now } : tournament;
  if (tournament.endedAt === undefined) return tournament;
  const { endedAt: _, ...rest } = tournament;
  return rest as T;
}

/** Locks a tournament that has a winner. Ratings only count locked tournaments. */
export function finish<T extends Tournament>(tournament: T, now = Date.now()): T {
  if (!isFinished(tournament)) throw new Error('The tournament isn’t over yet.');
  // The unlock window runs from the first time it was finished.
  return { ...tournament, locked: true, finishedAt: tournament.finishedAt ?? now };
}

/** When the league stops being able to unlock it; the owner always can. */
export function unlockableUntil(tournament: Tournament): number | undefined {
  return tournament.finishedAt === undefined ? undefined : tournament.finishedAt + UNLOCK_WINDOW;
}

export function canUnlock(tournament: Tournament, account: Account, now = Date.now()): boolean {
  if (!tournament.locked) return false;
  if (account.role === 'owner') return true;
  return account.role === 'keyholder' && now < (unlockableUntil(tournament) ?? 0);
}

/**
 * What the Finish and lock question tells this person about unlocking it
 * again, worked out the same way as canUnlock: the owner can at any time,
 * the league key for 24 hours from the first finish, anyone else never.
 */
export function unlockPromise(tournament: Tournament, account: Account, now = Date.now()): string {
  if (account.role === 'owner') return 'As the owner, you can unlock it again at any time if something is wrong.';
  if (account.role === 'keyholder') {
    const until = unlockableUntil(finish(tournament, now))!;
    if (now < until) {
      const when =
        tournament.finishedAt === undefined
          ? 'for the next 24 hours'
          : `until ${new Date(until).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}`;
      return `If something is wrong, you can unlock it again ${when}; after that only the app’s owner can.`;
    }
  }
  return 'Only the app’s owner can unlock it again, so check the results first.';
}

export function unlock<T extends Tournament>(tournament: T, account: Account, now = Date.now()): T {
  if (!canUnlock(tournament, account, now)) throw new Error('It’s too late to unlock this tournament.');
  return { ...tournament, locked: false };
}
