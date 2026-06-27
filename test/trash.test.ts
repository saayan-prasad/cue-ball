import { describe, expect, it } from 'vitest';
import { computeRatings } from '../src/ratings';
import { createTournament } from '../src/tournament';
import { canRestore, expired, isDeleted, moveToTrash, restore, RESTORE_WINDOW } from '../src/trash';
import { playOut } from './helpers';

describe('deleting tournaments', () => {
  const t = createTournament('Tuesday', ['p1', 'p2', 'p3']);

  it('can be brought back for two days', () => {
    const gone = moveToTrash(t, 0);
    expect(isDeleted(gone)).toBe(true);
    expect(canRestore(gone, RESTORE_WINDOW - 1)).toBe(true);
    expect(canRestore(gone, RESTORE_WINDOW)).toBe(false);
    expect(restore(gone, 10)).toEqual(t);
    expect(() => restore(gone, RESTORE_WINDOW)).toThrow();
  });

  it('lists the ones to remove for good', () => {
    const old = moveToTrash(t, 0);
    const recent = moveToTrash({ ...t, id: 'other' }, RESTORE_WINDOW);
    expect(expired([old, recent, t], RESTORE_WINDOW + 1)).toEqual([old]);
  });

  it('refuses locked tournaments', () => {
    expect(() => moveToTrash({ ...t, locked: true })).toThrow(/Unlock/);
  });

  it('never counts a deleted tournament for ratings', () => {
    const played = { ...t, bracket: playOut(t.bracket), locked: true };
    expect(computeRatings([played]).size).toBe(3);
    expect(computeRatings([{ ...played, deletedAt: 1 }]).size).toBe(0);
  });
});
