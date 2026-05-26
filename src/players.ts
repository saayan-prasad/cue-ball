import { newId } from './ids';

export type PlayerId = string;

export interface Player {
  id: PlayerId;
  name: string;
  /** Hidden players are left out of new tournaments but stay in old results. */
  hidden: boolean;
  createdAt: number;
}

export const MAX_NAME_LENGTH = 30;

/** Trims a name and collapses runs of spaces. */
export function cleanName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** Returns why a name can't be used, or null if it's fine. */
export function nameProblem(players: readonly Player[], name: string, exceptId?: PlayerId): string | null {
  const clean = cleanName(name);
  if (!clean) return 'Enter a name.';
  if (clean.length > MAX_NAME_LENGTH) return `Keep names to ${MAX_NAME_LENGTH} characters.`;
  const lower = clean.toLocaleLowerCase();
  const taken = players.find((p) => p.id !== exceptId && p.name.toLocaleLowerCase() === lower);
  if (taken) return `There is already a player called ${taken.name}.`;
  return null;
}

export function createPlayer(players: readonly Player[], name: string, now = Date.now()): Player {
  const problem = nameProblem(players, name);
  if (problem) throw new Error(problem);
  return { id: newId(), name: cleanName(name), hidden: false, createdAt: now };
}

export function renamePlayer(players: readonly Player[], player: Player, name: string): Player {
  const problem = nameProblem(players, name, player.id);
  if (problem) throw new Error(problem);
  return { ...player, name: cleanName(name) };
}

export function setHidden(player: Player, hidden: boolean): Player {
  return { ...player, hidden };
}

export function sortByName<T extends { name: string }>(players: readonly T[]): T[] {
  return [...players].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/** Splits "Ann, Bob,Cat" into names, dropping empty ones. */
export function splitNames(text: string): string[] {
  return text.split(',').map(cleanName).filter(Boolean);
}

/**
 * Creates a player for each comma-separated name. Names that can't be used
 * are skipped and reported; the rest are still created.
 */
export function createPlayers(
  players: readonly Player[],
  text: string,
  now = Date.now(),
): { created: Player[]; rejected: string[]; problems: string[] } {
  const names = splitNames(text);
  if (names.length === 0) return { created: [], rejected: [], problems: ['Enter a name.'] };
  const created: Player[] = [];
  const rejected: string[] = [];
  const problems: string[] = [];
  for (const name of names) {
    const problem = nameProblem([...players, ...created], name);
    if (problem) {
      rejected.push(name);
      problems.push(problem);
    } else {
      created.push(createPlayer([...players, ...created], name, now));
    }
  }
  return { created, rejected, problems };
}

/** The player with this name, ignoring case and extra spaces. */
export function findByName(players: readonly Player[], name: string): Player | undefined {
  const lower = cleanName(name).toLocaleLowerCase();
  return players.find((p) => p.name.toLocaleLowerCase() === lower);
}
