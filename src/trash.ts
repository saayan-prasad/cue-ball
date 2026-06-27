import type { Tournament } from './tournament';

/** How long a deleted tournament can be brought back. */
export const RESTORE_WINDOW = 2 * 24 * 60 * 60 * 1000;

export function isDeleted(tournament: Tournament): boolean {
  return tournament.deletedAt !== undefined;
}

/** Deleting only marks it; it is removed for good once the window has passed. */
export function moveToTrash(tournament: Tournament, now = Date.now()): Tournament {
  if (tournament.locked) throw new Error('Unlock the tournament before deleting it.');
  return { ...tournament, deletedAt: now };
}

export function canRestore(tournament: Tournament, now = Date.now()): boolean {
  return tournament.deletedAt !== undefined && now < tournament.deletedAt + RESTORE_WINDOW;
}

export function restore(tournament: Tournament, now = Date.now()): Tournament {
  if (!canRestore(tournament, now)) throw new Error('It’s too late to bring this tournament back.');
  const { deletedAt: _, ...rest } = tournament;
  return rest;
}

/** Deleted tournaments whose time to be brought back is up. */
export function expired(tournaments: readonly Tournament[], now = Date.now()): Tournament[] {
  return tournaments.filter((t) => isDeleted(t) && !canRestore(t, now));
}
