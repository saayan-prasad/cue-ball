import { renamePlayer, type Player } from './players';
import type { Store } from './store/store';
import type { Tournament } from './tournament';

export interface Backup {
  app: 'cue-ball';
  version: 1;
  exportedAt: number;
  players: Player[];
  tournaments: Tournament[];
}

export function makeBackup(players: Player[], tournaments: Tournament[], now = Date.now()): Backup {
  return { app: 'cue-ball', version: 1, exportedAt: now, players, tournaments };
}

/** Reads a backup file's text, with a plain message if it isn't one. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('That file isn’t a backup from this app.');
  }
  const b = data as Partial<Backup>;
  if (!b || b.app !== 'cue-ball' || !Array.isArray(b.players) || !Array.isArray(b.tournaments)) {
    throw new Error('That file isn’t a backup from this app.');
  }
  if (b.version !== 1) throw new Error('That backup is from a newer version of the app.');
  const playerOk = (p: Player) => typeof p?.id === 'string' && typeof p?.name === 'string';
  const tournamentOk = (t: Tournament) =>
    typeof t?.id === 'string' &&
    Array.isArray(t?.players) &&
    (t.kind === 'killer' ? typeof t.lives === 'number' && Array.isArray(t.shots) : Array.isArray(t?.bracket?.matches));
  if (!b.players.every(playerOk) || !b.tournaments.every(tournamentOk)) {
    throw new Error('That backup is damaged.');
  }
  return b as Backup;
}

/** What restoring a backup into a league that already has something in it would do. */
export function restoreClashes(
  backup: Backup,
  players: readonly Player[],
  tournaments: readonly Tournament[],
): { replaced: Tournament[]; doubled: string[] } {
  const inBackup = new Set(backup.tournaments.map((t) => t.id));
  const ids = new Map(players.map((p) => [p.name.toLocaleLowerCase(), p.id]));
  const known = new Set(players.map((p) => p.id));
  return {
    /** Tournaments here that go back to how the backup has them. */
    replaced: tournaments.filter((t) => inBackup.has(t.id)),
    /** Names that would be in the league twice: here already, as another player. */
    doubled: backup.players
      .filter((p) => !known.has(p.id) && ids.has(p.name.toLocaleLowerCase()))
      .map((p) => p.name),
  };
}

/**
 * Adds everything in a backup. Players and tournaments already here with the
 * same id are replaced by the backup's version; everything else is kept.
 * Names going back to the backup's count as name changes, except for the
 * owner (`unlimited`). `onProgress` hears how many are saved so far, as it
 * can take a while online.
 */
export async function restoreBackup(
  store: Store,
  backup: Backup,
  unlimited = false,
  onProgress: (done: number, total: number) => void = () => {},
): Promise<void> {
  const total = backup.players.length + backup.tournaments.length;
  let done = 0;
  onProgress(done, total);
  const here = new Set((await store.players()).map((p) => p.id));
  for (const player of backup.players) {
    if (!here.has(player.id)) await store.savePlayer(player);
    else {
      await store.updatePlayer(player.id, (latest) => {
        const { name, pastNames = [] } = renamePlayer([], latest, player.name, { unlimited });
        return { ...player, name, pastNames };
      });
    }
    onProgress(++done, total);
  }
  for (const tournament of backup.tournaments) {
    await store.saveTournament(tournament);
    onProgress(++done, total);
  }
}

/**
 * cue-ball-backup-tuesday-league-2026-12-08.json: which league it's from and
 * the day it was made, on this phone's calendar, so backups of several
 * leagues can be told apart.
 */
export function backupFileName(code: string, now = new Date()): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `cue-ball-backup-${code}-${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}.json`;
}
