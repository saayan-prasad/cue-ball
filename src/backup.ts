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
    typeof t?.id === 'string' && Array.isArray(t?.players) && Array.isArray(t?.bracket?.matches);
  if (!b.players.every(playerOk) || !b.tournaments.every(tournamentOk)) {
    throw new Error('That backup is damaged.');
  }
  return b as Backup;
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

export function backupFileName(now = new Date()): string {
  return `cue-ball-backup-${now.toISOString().slice(0, 10)}.json`;
}
