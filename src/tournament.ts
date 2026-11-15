import { buildBracket } from './bracket/build';
import type { Bracket, LateLoser } from './bracket/types';
import { newId } from './ids';
import type { PlayerId } from './players';

export interface Tournament {
  id: string;
  name: string;
  createdAt: number;
  /** The draw: everyone in the winners bracket, in order, late arrivals included. */
  players: PlayerId[];
  /** Late arrivals who went straight into the losers bracket. */
  lateLosers?: LateLoser[];
  bracket: Bracket;
  /** Finished tournaments are locked: nothing can change, and they count for ratings. */
  locked?: boolean;
  /** When it was first finished; the unlock window runs from here. */
  finishedAt?: number;
  /** Set when deleted; it can be brought back for a while (see trash.ts). */
  deletedAt?: number;
  /** The draw before the last late arrival, so it can be undone. */
  undo?: { label: string; players: PlayerId[]; lateLosers?: LateLoser[] };
}

/** A name like "Tuesday, December 10, 2026", the year included so every year's are told apart. */
export function defaultName(date = new Date()): string {
  return date.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * A tournament still being played that was started today, newest first: what
 * someone starting one tonight most likely wants instead.
 */
export function startedToday<T extends { createdAt: number; locked?: boolean; deletedAt?: number }>(tournaments: T[], now = new Date()): T | undefined {
  const today = now.toDateString();
  return tournaments
    .filter((t) => !t.locked && t.deletedAt === undefined && new Date(t.createdAt).toDateString() === today)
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

/** Still called by the day it was started on, so its date needn't be shown again. */
export function namedForItsDay(t: { name: string; createdAt: number }): boolean {
  return t.name === defaultName(new Date(t.createdAt));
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
): Tournament {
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
export function canEditPlayers(tournament: Tournament): boolean {
  return !tournament.locked && tournament.bracket.results.length === 0;
}

/** Everyone who hasn't withdrawn. */
export function playing(tournament: Tournament): PlayerId[] {
  const withdrawn = new Set(tournament.bracket.withdrawn ?? []);
  return everyone(tournament).filter((p) => !withdrawn.has(p));
}

/**
 * Changes who is playing, before any game is recorded. Those who stay keep
 * their order in the draw and the others go in at random places, which is as
 * fair as drawing again. Everyone starts in the winners bracket.
 */
export function editPlayers(
  tournament: Tournament,
  { add, remove }: { add: readonly PlayerId[]; remove: readonly PlayerId[] },
  random = Math.random,
): Tournament {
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
  return [...tournament.players, ...(tournament.lateLosers ?? []).map((l) => l.player)];
}
