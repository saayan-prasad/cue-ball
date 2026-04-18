import type { PlayerId } from '../players';
import type { Bracket, Match, Occupant } from './types';

/** The bracket size: the smallest power of two that fits everyone. */
export function bracketSize(players: number): number {
  let size = 2;
  while (size < players) size *= 2;
  return size;
}

/**
 * Builds a double-elimination bracket for players in the given order (shuffle
 * them first for a random draw). Empty places become byes, spread out so no
 * first-round match is a bye against a bye.
 */
export function buildBracket(players: readonly PlayerId[]): Bracket {
  if (players.length < 2) throw new Error('A tournament needs at least two players.');
  if (new Set(players).size !== players.length) throw new Error('A player is in the draw twice.');

  const size = bracketSize(players.length);
  const rounds = Math.log2(size);
  const firstRound = size / 2;
  const byes = size - players.length;
  const byeMatches = new Set<number>();
  for (let i = 0; i < byes; i++) byeMatches.add(Math.floor((i * firstRound) / byes));

  const matches: Match[] = [];
  const queue = [...players];
  for (let j = 0; j < firstRound; j++) {
    const a: Occupant = queue.shift()!;
    const b: Occupant = byeMatches.has(j) ? null : queue.shift()!;
    matches.push({ id: winners(1, j), side: 'W', round: 1, slots: [{ seat: a }, { seat: b }] });
  }
  for (let r = 2; r <= rounds; r++) {
    for (let j = 0; j < size >> r; j++) {
      matches.push({
        id: winners(r, j),
        side: 'W',
        round: r,
        slots: [{ winnerOf: winners(r - 1, 2 * j) }, { winnerOf: winners(r - 1, 2 * j + 1) }],
      });
    }
  }
  return { matches, results: [] };
}

const winners = (round: number, index: number) => `W${round}-${index + 1}`;
