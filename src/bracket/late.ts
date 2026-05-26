import type { PlayerId } from '../players';
import { rebuild } from './rebuild';
import type { Bracket, LateLoser } from './types';

function checkNew(draw: readonly PlayerId[], lateLosers: readonly LateLoser[], player: PlayerId): void {
  if (draw.includes(player) || lateLosers.some((l) => l.player === player)) {
    throw new Error('That player is already in the tournament.');
  }
}

/**
 * Fits a late arrival into the winners bracket by adding them to the end of
 * the draw: they play whoever is waiting for round 2, or wait themselves and
 * join in round 2. Undefined if that would change a game already played.
 */
export function addToWinners(
  bracket: Bracket,
  draw: readonly PlayerId[],
  player: PlayerId,
  lateLosers: readonly LateLoser[] = [],
): { draw: PlayerId[]; bracket: Bracket } | undefined {
  checkNew(draw, lateLosers, player);
  const next = [...draw, player];
  const rebuilt = rebuild(bracket, next, lateLosers);
  return rebuilt && { draw: next, bracket: rebuilt };
}

/**
 * Puts a late arrival straight into the losers bracket, as if they had lost
 * once: they join the earliest group of winners-bracket losers that they can
 * without changing a game already played. Undefined if there is none.
 */
export function addToLosers(
  bracket: Bracket,
  draw: readonly PlayerId[],
  player: PlayerId,
  lateLosers: readonly LateLoser[] = [],
): { lateLosers: LateLoser[]; bracket: Bracket } | undefined {
  checkNew(draw, lateLosers, player);
  const rounds = Math.max(...bracket.matches.filter((m) => m.side === 'W').map((m) => m.round));
  for (let round = 1; round <= rounds; round++) {
    const next = [...lateLosers, { player, round }];
    const rebuilt = rebuild(bracket, draw, next);
    if (rebuilt) return { lateLosers: next, bracket: rebuilt };
  }
  return undefined;
}
