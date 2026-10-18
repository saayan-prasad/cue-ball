import { describe, expect, it } from 'vitest';
import { canUnlock, finish, isFinished, unlock, UNLOCK_WINDOW } from '../src/lock';
import { createTournament, type Tournament } from '../src/tournament';
import { playOut } from './helpers';

const league = { role: 'keyholder' as const };
const owner = { role: 'owner' as const };
const viewer = { role: 'viewer' as const };

function finished(): Tournament {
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

  it('keeps the window from the first finish when locked again', () => {
    const again = finish(unlock(finish(finished(), 0), league, 10), 20 * 60 * 60 * 1000);
    expect(again.finishedAt).toBe(0);
    expect(canUnlock(again, league, UNLOCK_WINDOW + 1)).toBe(false);
  });

  it('cannot be unlocked when it isn’t locked', () => {
    expect(canUnlock(finished(), owner)).toBe(false);
  });
});
