import { buildBracket } from './bracket/build';
import type { Bracket, LateLoser } from './bracket/types';
import { newId } from './ids';
import type { Shot } from './killer';
import type { PlayerId } from './players';

/** What every kind of tournament has. */
interface TournamentBase {
  id: string;
  name: string;
  /** When it was started (Start tournament pressed), by the phone's clock. */
  createdAt: number;
  /**
   * When its winner was decided, by the phone's clock; none while it's being
   * played, and gone again if that last result is undone (see markEnd). Not
   * shown: with the start, it tells apart tournaments that look alike.
   */
  endedAt?: number;
  /** Finished tournaments are locked: nothing can change, and they count for ratings. */
  locked?: boolean;
  /** When it was first finished; the unlock window runs from here. */
  finishedAt?: number;
  /** Set when deleted; it can be brought back for a while (see trash.ts). */
  deletedAt?: number;
}

/**
 * Double elimination, with a winners and a losers bracket. These were saved
 * before there was any other kind, so they have no `kind`.
 */
export interface BracketTournament extends TournamentBase {
  kind?: undefined;
  /** The draw: everyone in the winners bracket, in order, late arrivals included. */
  players: PlayerId[];
  /** Late arrivals who went straight into the losers bracket. */
  lateLosers?: LateLoser[];
  bracket: Bracket;
  /** The draw before the last late arrival, so it can be undone. */
  undo?: { label: string; players: PlayerId[]; lateLosers?: LateLoser[] };
}

/** Killer (see killer.ts): everyone takes turns with a few lives, and the last one left wins. */
export interface KillerTournament extends TournamentBase {
  kind: 'killer';
  /** Everyone playing, in the order they shoot. */
  players: PlayerId[];
  /** How many lives each player started with. */
  lives: number;
  /** Every shot taken so far; the rest is worked out from these. */
  shots: Shot[];
}

export type Tournament = BracketTournament | KillerTournament;

/** Which kind a tournament is. */
export function isKiller(t: Tournament): t is KillerTournament {
  return t.kind === 'killer';
}

/** Until this hour of the morning it's still the night before: a league night goes on after midnight. */
export const NIGHT_ENDS_AT = 6;

/** The day a league night at this moment started on: before 6 AM, the day before. */
export function leagueNight(date = new Date()): Date {
  const night = new Date(date);
  if (night.getHours() < NIGHT_ENDS_AT) night.setDate(night.getDate() - 1);
  night.setHours(12, 0, 0, 0);
  return night;
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/**
 * A name like "Tuesday 8 December 2026" for the night it's played on, the
 * year included so every year's are told apart. Always written this way, in
 * English, whatever language a phone is set to, so every phone in a league
 * gives the same night the same name.
 */
export function defaultName(date = new Date()): string {
  const night = leagueNight(date);
  return `${WEEKDAYS[night.getDay()]} ${night.getDate()} ${MONTHS[night.getMonth()]} ${night.getFullYear()}`;
}

/**
 * A tournament still being played that was started tonight (since 6 AM, or
 * the night before if it's not 6 AM yet), newest first: what someone starting
 * one tonight most likely wants instead.
 */
export function startedToday<T extends { createdAt: number; locked?: boolean; deletedAt?: number }>(tournaments: T[], now = new Date()): T | undefined {
  const tonight = leagueNight(now).toDateString();
  return tournaments
    .filter((t) => !t.locked && t.deletedAt === undefined && leagueNight(new Date(t.createdAt)).toDateString() === tonight)
    .sort((a, b) => b.createdAt - a.createdAt)[0];
}

/**
 * Whether a tournament (not deleted) already has this name, ignoring case and
 * spaces at the ends, so every one in the list can be told apart.
 */
export function nameTaken(name: string, tournaments: { name: string; deletedAt?: number }[]): boolean {
  const wanted = name.trim().toLocaleLowerCase();
  return tournaments.some((t) => t.deletedAt === undefined && t.name.trim().toLocaleLowerCase() === wanted);
}

/** The longest a tournament's name can be: room for any day's name, "· Killer 2" included, and a bit more. */
export const MAX_TOURNAMENT_NAME = 60;

/**
 * Why a tournament can't have `name`, or null if it can: it needs one, not
 * too long, that no other tournament (not deleted) has.
 */
export function tournamentNameProblem(name: string, tournaments: { name: string; deletedAt?: number }[]): string | null {
  const clean = name.trim();
  if (!clean) return 'Enter a name.';
  if (clean.length > MAX_TOURNAMENT_NAME) return `Keep names to ${MAX_TOURNAMENT_NAME} characters.`;
  if (nameTaken(clean, tournaments)) return `There’s already a tournament called “${clean}”.`;
  return null;
}

/** Why a tournament can't be renamed to `name`, or null if it can: as when starting one. */
export function renameProblem(t: { id: string }, name: string, tournaments: { id: string; name: string; deletedAt?: number }[]): string | null {
  return tournamentNameProblem(name, tournaments.filter((other) => other.id !== t.id));
}

/**
 * `name`, or if a tournament already has it, the first of "name · 2",
 * "name · 3" … that's free; for a game of Killer "… · Killer 2". So a second
 * tournament on one night gets a default name of its own.
 */
export function freeName(name: string, tournaments: { name: string; deletedAt?: number }[]): string {
  if (!nameTaken(name, tournaments)) return name;
  const numbered = (n: number) => (name.endsWith('· Killer') ? `${name} ${n}` : `${name} · ${n}`);
  let n = 2;
  while (nameTaken(numbered(n), tournaments)) n++;
  return numbered(n);
}

/** A game of Killer's name, so it isn't the same as that night's tournament's. */
export function killerName(date = new Date()): string {
  return `${defaultName(date)} · Killer`;
}

/**
 * Still called by the day it was started on, so its date needn't be shown
 * again. Goes by the date, so it's the same on every phone: names given
 * before they were always in English count too, as this phone or a British or
 * American one wrote them, with or without the year, and a second one on the
 * same night ("· 2", "· Killer 2") as well.
 */
export function namedForItsDay(t: { name: string; createdAt: number }): boolean {
  const plain = (name: string) => name.replace(/,/g, '').replace(/\s+/g, ' ').trim();
  const name = plain(t.name.replace(/\s*·\s*(Killer(\s+\d+)?|\d+)\s*$/, ''));
  if (name === defaultName(new Date(t.createdAt))) return true;
  // Older names went by the calendar day, not the night.
  const days = [leagueNight(new Date(t.createdAt)), new Date(t.createdAt)];
  const ways: Intl.DateTimeFormatOptions[] = [
    { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
    { weekday: 'long', day: 'numeric', month: 'long' },
  ];
  return days.some((day) =>
    [undefined, 'en-GB', 'en-US'].some((locale) => ways.some((way) => plain(day.toLocaleDateString(locale, way)) === name)),
  );
}

/** Fisher-Yates shuffle into a new array. */
export function shuffled<T>(items: readonly T[], random = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** Starts a tournament with a random draw. */
export function createTournament(
  name: string,
  players: readonly PlayerId[],
  random = Math.random,
  now = Date.now(),
): BracketTournament {
  const draw = shuffled(players, random);
  return {
    id: newId(),
    name: name.trim() || defaultName(new Date(now)),
    createdAt: now,
    players: draw,
    bracket: buildBracket(draw),
  };
}

/** Who can still be swapped in or out: the list is open until the first game is recorded. */
export function canEditPlayers(tournament: BracketTournament): boolean {
  return !tournament.locked && tournament.bracket.results.length === 0;
}

/** Everyone who hasn't withdrawn. */
export function playing(tournament: BracketTournament): PlayerId[] {
  const withdrawn = new Set(tournament.bracket.withdrawn ?? []);
  return everyone(tournament).filter((p) => !withdrawn.has(p));
}

/**
 * Changes who is playing, before any game is recorded. Those who stay keep
 * their order in the draw and the others go in at random places, which is as
 * fair as drawing again. Everyone starts in the winners bracket.
 */
export function editPlayers(
  tournament: BracketTournament,
  { add, remove }: { add: readonly PlayerId[]; remove: readonly PlayerId[] },
  random = Math.random,
): BracketTournament {
  if (!canEditPlayers(tournament)) throw new Error('A game has been recorded, so the players can’t be edited any more. Add a late player or withdraw someone instead.');
  const before = playing(tournament);
  const draw = before.filter((p) => !remove.includes(p));
  const coming = add.filter((p) => !draw.includes(p));
  if (coming.length === 0 && draw.length === before.length) return tournament;
  for (const player of coming) draw.splice(Math.floor(random() * (draw.length + 1)), 0, player);
  if (draw.length < 2) throw new Error('A tournament needs at least two players.');
  const { lateLosers: _, undo: __, ...rest } = tournament;
  return { ...rest, players: draw, bracket: buildBracket(draw) };
}

/** Everyone in the tournament, including late arrivals in the losers bracket. */
export function everyone(tournament: Tournament): PlayerId[] {
  if (isKiller(tournament)) return tournament.players;
  return [...tournament.players, ...(tournament.lateLosers ?? []).map((l) => l.player)];
}
