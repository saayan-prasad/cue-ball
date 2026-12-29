import { describe, expect, it } from 'vitest';
import { canUnlock, finish, isFinished, markEnd, unlock, UNLOCK_WINDOW, unlockPromise } from '../src/lock';
import { createTournament, type BracketTournament } from '../src/tournament';
import { playOut } from './helpers';

const league = { role: 'keyholder' as const };
const owner = { role: 'owner' as const };
const viewer = { role: 'viewer' as const };

function finished(): BracketTournament {
  const t = createTournament('Tuesday', ['p1', 'p2', 'p3', 'p4']);
  return { ...t, bracket: playOut(t.bracket) };
}

describe('locking', () => {
  it('only finishes a tournament that has a winner', () => {
    expect(() => finish(createTournament('x', ['a', 'b']))).toThrow();
    expect(isFinished(finished())).toBe(true);
    expect(finish(finished(), 1000)).toMatchObject({ locked: true, finishedAt: 1000 });
  });

  it('lets the league unlock for 24 hours, the owner always, viewers never', () => {
    const t = finish(finished(), 0);
    expect(canUnlock(t, league, UNLOCK_WINDOW - 1)).toBe(true);
    expect(canUnlock(t, league, UNLOCK_WINDOW)).toBe(false);
    expect(canUnlock(t, owner, UNLOCK_WINDOW * 30)).toBe(true);
    expect(canUnlock(t, viewer, 0)).toBe(false);
    expect(canUnlock(t, { role: 'member' }, 0)).toBe(false); // only the owner (or a league key) unlocks
    expect(() => unlock(t, league, UNLOCK_WINDOW + 1)).toThrow();
    expect(unlock(t, league, 5).locked).toBe(false);
  });

  it('tells each person who is finishing it who can unlock it again, as canUnlock decides', () => {
    const t = finished();
    expect(unlockPromise(t, owner)).toMatch(/you can unlock it again at any time/);
    expect(unlockPromise(t, league, 0)).toMatch(/you can unlock it again for the next 24 hours/);
    expect(unlockPromise(t, { role: 'member' })).toMatch(/^Only the app’s owner can unlock it/);
    // Finished before and unlocked: the 24 hours still run from the first time.
    const again = unlock(finish(t, 0), league, 10);
    expect(unlockPromise(again, league, 60 * 60 * 1000)).toMatch(/you can unlock it again until /);
    expect(unlockPromise(again, league, UNLOCK_WINDOW)).toMatch(/^Only the app’s owner/);
    for (const [account, now] of [[owner, 0], [league, 0], [league, UNLOCK_WINDOW], [{ role: 'member' as const }, 0]] as const) {
      const locked = finish(again, now);
      expect(/^Only/.test(unlockPromise(again, account, now)), account.role).toBe(!canUnlock(locked, account, now));
    }
  });

  it('keeps the window from the first finish when locked again', () => {
    const again = finish(unlock(finish(finished(), 0), league, 10), 20 * 60 * 60 * 1000);
    expect(again.finishedAt).toBe(0);
    expect(canUnlock(again, league, UNLOCK_WINDOW + 1)).toBe(false);
  });

  it('cannot be unlocked when it isn’t locked', () => {
    expect(canUnlock(finished(), owner)).toBe(false);
  });

  it('marks when the winner was decided, keeps it, and takes it away if that is undone', () => {
    const playing = createTournament('x', ['a', 'b', 'c', 'd']);
    expect(markEnd(playing, 5)).toBe(playing);
    expect(markEnd(playing, 5)).not.toHaveProperty('endedAt');
    const ended = markEnd(finished(), 100);
    expect(ended.endedAt).toBe(100);
    // Later changes, such as locking it, keep the moment it ended.
    expect(markEnd(finish(ended, 200), 300).endedAt).toBe(100);
    // Undoing the last result: no winner, so no end; deciding it again ends it then.
    const undone = markEnd({ ...ended, bracket: playing.bracket }, 400);
    expect(undone).not.toHaveProperty('endedAt');
    expect(markEnd({ ...undone, bracket: ended.bracket }, 500).endedAt).toBe(500);
  });
});
