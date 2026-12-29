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
  /**
   * Joined into this other player, found to be the same person (see
   * join.ts): their games count as that player's, under that player's name.
   */
  joinedTo?: PlayerId;
}

export interface PastName {
  name: string;
  /** When it stopped being their name. */
  until: number;
}

export const MAX_NAME_LENGTH = 30;

/** Said when a tournament would have fewer than two players. */
export const PICK_TWO = 'Pick at least 2 players: tick who’s playing.';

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

/**
 * Who each player counts as: themselves, or the player they were joined into
 * (and so on, if that one was joined too). Unknown ids count as themselves.
 */
export function keptIds(players: readonly Player[]): (id: PlayerId) => PlayerId {
  const byId = new Map(players.map((p) => [p.id, p]));
  return (id) => {
    let player = byId.get(id);
    // Never more steps than players: a loop, which shouldn't happen, can't hang.
    for (let steps = 0; player?.joinedTo && byId.has(player.joinedTo) && steps < byId.size; steps++) player = byId.get(player.joinedTo);
    return player?.id ?? id;
  };
}

/** The player someone counts as (see keptIds). */
export function keptPlayer(players: readonly Player[], player: Player): Player {
  const id = keptIds(players)(player.id);
  return players.find((p) => p.id === id) ?? player;
}

/** Everyone's name by id, a joined player under the name of the player they were joined into. */
export function playerNames(players: readonly Player[]): Map<PlayerId, string> {
  const kept = keptIds(players);
  const byId = new Map(players.map((p) => [p.id, p.name]));
  return new Map(players.map((p) => [p.id, byId.get(kept(p.id)) ?? p.name]));
}

/** The players to list and pick from: everyone not joined into someone else. */
export function inLeague<T extends Player>(players: readonly T[]): T[] {
  return players.filter((p) => !p.joinedTo);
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
  /** The person went to another page while being asked: nothing was added. */
  left?: true;
}

/** Everyone in the league, or how to read them again, to see who's been added meanwhile. */
export type PlayersNow = readonly Player[] | (() => readonly Player[] | Promise<readonly Player[]>);

/**
 * Creates a player for each name, separated by commas or semicolons. Names
 * that are already players, and ones that can't be used, are skipped and
 * reported; the rest are still created. A name that only differs from a
 * player's by accents goes to `ask`, one at a time; without it, it isn't added.
 * Others can add players while a question is open, on another phone, so after
 * each answer the players are read again from `latest`. Leaving the page
 * while asked adds nothing at all.
 */
export async function createPlayers(latest: PlayersNow, text: string, ask?: AskLookalike, now = Date.now()): Promise<AddedNames> {
  const read = async () => (typeof latest === 'function' ? await latest() : latest);
  let players = await read();
  const names = splitNames(text);
  const added: AddedNames = { created: [], existing: [], rejected: [], problems: [] };
  if (names.length === 0) return { ...added, problems: ['Enter a name.'] };
  const short = (name: string) => (name.length > 20 ? `${name.slice(0, 20)}…` : name);
  const already = (named: Player) => {
    // A name of someone joined into another player is that player.
    const player = keptPlayer([...players, ...added.created], named);
    if (!added.existing.includes(player) && !added.created.includes(player)) added.existing.push(player);
  };
  for (const typed of names) {
    let name = typed;
    let all = [...players, ...added.created];
    const found = namedAs(all, name);
    if (found) {
      already(found);
      continue;
    }
    const like = lookalike(all, name);
    if (like) {
      const before = new Set(players.map((p) => p.id));
      const answer: LookalikeAnswer = ask ? await ask(name, like) : { kind: 'cancel' };
      if (answer.kind === 'left') return { created: [], existing: [], rejected: [], problems: [], left: true };
      // Others may have been added meanwhile, on another phone: anyone just
      // created who's now in the league already is them instead.
      players = await read();
      for (const player of [...added.created]) {
        const there = findByName(players, player.name);
        if (there) {
          added.created.splice(added.created.indexOf(player), 1);
          already(there);
        }
      }
      all = [...players, ...added.created];
      if (answer.kind === 'same') {
        already(findByName(all, like.name) ?? like);
        continue;
      }
      if (answer.kind === 'cancel') {
        added.rejected.push(typed);
        added.problems.push(`${short(typed)} wasn’t added: ${like.name} is already a player.`);
        continue;
      }
      name = answer.name;
      // The name they gave was just added by someone else: it's that player.
      const there = findByName(players, name);
      if (there && !before.has(there.id)) {
        already(there);
        continue;
      }
    }
    const problem = newNameProblem(all, name);
    if (problem) {
      added.rejected.push(typed);
      added.problems.push(`${short(name)} wasn’t added: ${problem.charAt(0).toLocaleLowerCase()}${problem.slice(1)}`);
    } else {
      added.created.push(createPlayer(all, name, now));
    }
  }
  return added;
}

/** How soon after adding names an Add with an empty box counts as the second tap of a double tap. */
export const DOUBLE_TAP = 1000;

/**
 * Add pressed with an empty box just after names were added: the second tap
 * of a double tap, to ignore rather than answer with "Enter a name.".
 */
export function secondTap(text: string, addedAt: number, now = Date.now()): boolean {
  return splitNames(text).length === 0 && now - addedAt < DOUBLE_TAP;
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

/** Whether a name has accents, as in Céline or Zoë. */
function hasAccents(name: string): boolean {
  return /\p{M}/u.test(name.normalize('NFD'));
}

/**
 * The player this name simply is: their exact name, or in other capitals when
 * it has no accents ("ann" for Ann), extra spaces aside. Typed any other way
 * than a name with accents is ("Celine", "CÉLINE" or "céline" for Céline), it's
 * a lookalike, to ask about.
 */
export function namedAs(players: readonly Player[], name: string): Player | undefined {
  const clean = cleanName(name);
  const lower = clean.toLocaleLowerCase();
  return players.find((p) => p.name === clean) ?? players.find((p) => !hasAccents(p.name) && p.name.toLocaleLowerCase() === lower);
}

/** A name without accents or capitals, its spaces tidied: "Zoë " and "zoe" are both "zoe". */
export function plainName(name: string): string {
  return cleanName(name).normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase();
}

/**
 * Another player whose name differs from `name` only by accents, or by
 * capitals when it has accents: Céline for "Celine", "CÉLINE" or "céline", or
 * Zoë for "zoe". Most likely the same person, typed differently. Not one this
 * name simply is (see namedAs). `exceptId`: the player being renamed.
 */
export function lookalike(players: readonly Player[], name: string, exceptId?: PlayerId): Player | undefined {
  const others = players.filter((p) => p.id !== exceptId);
  if (namedAs(others, name)) return undefined;
  const plain = plainName(name);
  return others.find((p) => plainName(p.name) === plain);
}

/**
 * What to do with a name that looks like another player's: it's them
 * ('same'), someone new with a name that tells them apart, say "Celine M."
 * ('new'), leave it ('cancel'), or nothing at all, as the person went to
 * another page ('left').
 */
export type LookalikeAnswer = { kind: 'same' } | { kind: 'new'; name: string } | { kind: 'cancel' } | { kind: 'left' };
export type AskLookalike = (typed: string, like: Player) => Promise<LookalikeAnswer>;

/** How a typed name differs from a lookalike's: "its accents", "its capitals" or "its accents and capitals". */
export function howItDiffers(typed: string, name: string): string {
  const clean = cleanName(typed);
  const accents = clean.toLocaleLowerCase() !== name.toLocaleLowerCase();
  const capitals = clean.normalize('NFD').replace(/\p{M}/gu, '') !== name.normalize('NFD').replace(/\p{M}/gu, '');
  return accents && capitals ? 'its accents and capitals' : accents ? 'its accents' : 'its capitals';
}

/** Why a name for someone new can't be used, lookalikes included, or null. */
export function newNameProblem(players: readonly Player[], name: string, exceptId?: PlayerId): string | null {
  const like = lookalike(players, name, exceptId);
  if (like) return `That looks too like ${like.name}. Add a surname or an initial to tell them apart.`;
  return nameProblem(players, name, exceptId);
}
