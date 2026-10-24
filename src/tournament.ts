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

/** Everyone in the tournament, including late arrivals in the losers bracket. */
export function everyone(tournament: Tournament): PlayerId[] {
  return [...tournament.players, ...(tournament.lateLosers ?? []).map((l) => l.player)];
}
