import type { PlayerId } from '../players';
import { rebuild } from './rebuild';
import type { Bracket } from './types';

/**
 * Fits a late arrival into the winners bracket by adding them to the end of
 * the draw: they play whoever is waiting for round 2, or wait themselves and
 * join in round 2. Undefined if that would change a game already played.
 */
export function addToWinners(
  bracket: Bracket,
  draw: readonly PlayerId[],
  player: PlayerId,
): { draw: PlayerId[]; bracket: Bracket } | undefined {
  if (draw.includes(player)) throw new Error('That player is already in the tournament.');
  const next = [...draw, player];
  const rebuilt = rebuild(bracket, next);
  return rebuilt && { draw: next, bracket: rebuilt };
}
