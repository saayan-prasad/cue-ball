import { newId } from './ids';

export type PlayerId = string;

export interface Player {
  id: PlayerId;
  name: string;
  /** Hidden players are left out of new tournaments but stay in old results. */
  hidden: boolean;
  createdAt: number;
  /** Names they had before, oldest first (see renamePlayer). */
  pastNames?: PastName[];
}

export interface PastName {
  name: string;
  /** When it stopped being their name. */
  until: number;
}

export const MAX_NAME_LENGTH = 30;

/** How long an earlier name is kept, at least. Also in firestore.rules. */
export const NAME_KEPT_FOR = 14 * 24 * 60 * 60 * 1000;

/** How many times a player's name can be changed within that time. Also in firestore.rules. */
export const MAX_RENAMES = 3;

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

/**
 * Gives a player another name, keeping the old one so it can be brought back.
 * Going back to an earlier name is always allowed (it swaps places with the
 * current one), so nobody can use up the changes and leave a bad name stuck.
 * `unlimited`: for the owner.
 */
export function renamePlayer(
  players: readonly Player[],
  player: Player,
  name: string,
  { unlimited = false, now = Date.now() } = {},
): Player {
  const problem = nameProblem(players, name, player.id);
  if (problem) throw new Error(problem);
  const clean = cleanName(name);
  if (clean === player.name) return player;
  let past = player.pastNames ?? [];
  const back = past.findIndex((p) => p.name === clean);
  if (back !== -1) past = past.filter((_, i) => i !== back);
  else if (past.length >= MAX_RENAMES) {
    const freeAt = past[0].until + NAME_KEPT_FOR;
    if (!unlimited && now < freeAt) {
      const day = new Date(freeAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long' });
      throw new Error(`${player.name}’s name has changed too often lately. You can go back to an earlier name, or pick a new one after ${day}.`);
    }
    past = past.slice(1);
  }
  return { ...player, name: clean, pastNames: [...past, { name: player.name, until: now }] };
}

/** Earlier names that can still be brought back, newest first. */
export function earlierNames(player: Player, now = Date.now()): PastName[] {
  return (player.pastNames ?? []).filter((p) => now < p.until + NAME_KEPT_FOR).reverse();
}

export function setHidden(player: Player, hidden: boolean): Player {
  return { ...player, hidden };
}

export function sortByName<T extends { name: string }>(players: readonly T[]): T[] {
  return [...players].sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }));
}

/** Splits "Ann, Bob;Cat" into names, at commas or semicolons, dropping empty ones. */
export function splitNames(text: string): string[] {
  return text.split(/[,;]/).map(cleanName).filter(Boolean);
}

/** What adding several names at once did. */
export interface AddedNames {
  /** New players. */
  created: Player[];
  /** Names that were already players (ignoring case), each player once. */
  existing: Player[];
  /** Names that couldn't be used, such as ones too long, and why. */
  rejected: string[];
  problems: string[];
}

/**
 * Creates a player for each name, separated by commas or semicolons. Names
 * that are already players, and ones that can't be used, are skipped and
 * reported; the rest are still created.
 */
export function createPlayers(players: readonly Player[], text: string, now = Date.now()): AddedNames {
  const names = splitNames(text);
  const added: AddedNames = { created: [], existing: [], rejected: [], problems: [] };
  if (names.length === 0) return { ...added, problems: ['Enter a name.'] };
  for (const name of names) {
    const all = [...players, ...added.created];
    const found = findByName(all, name);
    if (found) {
      if (!added.existing.includes(found) && !added.created.includes(found)) added.existing.push(found);
      continue;
    }
    const problem = nameProblem(all, name);
    if (problem) {
      added.rejected.push(name);
      added.problems.push(`${name.length > 20 ? `${name.slice(0, 20)}…` : name} wasn’t added: ${problem.charAt(0).toLocaleLowerCase()}${problem.slice(1)}`);
    } else {
      added.created.push(createPlayer(all, name, now));
    }
  }
  return added;
}

/** "Ann", "Ann and Bob", "Ann, Bob and Cat". */
export function listNames(names: readonly string[]): string {
  return names.length <= 1 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/**
 * What to tell someone after adding names: `done` says who was added, `failed`
 * what wasn't and why. `ticking`: on New tournament, where names already in
 * the league are ticked instead.
 */
export function addedMessage(added: AddedNames, { ticking = false } = {}): { done: string; failed: string } {
  const created = added.created.map((p) => p.name);
  const existing = added.existing.map((p) => p.name);
  const done = [
    created.length > 0 && `Added ${listNames(created)}.`,
    ticking && existing.length > 0 && `${listNames(existing)} ${existing.length === 1 ? 'was already a player' : 'were already players'}: ticked.`,
  ];
  const failed = [
    !ticking && existing.length > 0 && `${listNames(existing)} ${existing.length === 1 ? 'is already a player' : 'are already players'}, so not added again.`,
    ...added.problems,
  ];
  return { done: done.filter(Boolean).join(' '), failed: failed.filter(Boolean).join(' ') };
}

/** The player with this name, ignoring case and extra spaces. */
export function findByName(players: readonly Player[], name: string): Player | undefined {
  const lower = cleanName(name).toLocaleLowerCase();
  return players.find((p) => p.name.toLocaleLowerCase() === lower);
}
