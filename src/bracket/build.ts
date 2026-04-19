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
  matches.push(...losersBracket(size));
  matches.push(...grandFinal(size));
  return { matches, results: [] };
}

/**
 * The losers bracket. Its odd rounds pair up its own survivors (round 1 pairs
 * the first-round losers); its even rounds bring in the players who have just
 * lost in the winners bracket. They come in in reverse order, so two players
 * who just met are kept apart for as long as possible.
 */
function losersBracket(size: number): Match[] {
  if (size < 4) return [];
  const rounds = Math.log2(size);
  const matches: Match[] = [];
  for (let i = 0; i < size / 4; i++) {
    matches.push({
      id: losers(1, i),
      side: 'L',
      round: 1,
      slots: [{ loserOf: winners(1, 2 * i) }, { loserOf: winners(1, 2 * i + 1) }],
    });
  }
  for (let j = 1; j < rounds; j++) {
    const count = size >> (j + 1);
    for (let i = 0; i < count; i++) {
      matches.push({
        id: losers(2 * j, i),
        side: 'L',
        round: 2 * j,
        slots: [{ winnerOf: losers(2 * j - 1, i) }, { loserOf: winners(j + 1, count - 1 - i) }],
      });
    }
    if (j < rounds - 1) {
      for (let i = 0; i < count / 2; i++) {
        matches.push({
          id: losers(2 * j + 1, i),
          side: 'L',
          round: 2 * j + 1,
          slots: [{ winnerOf: losers(2 * j, 2 * i) }, { winnerOf: losers(2 * j, 2 * i + 1) }],
        });
      }
    }
  }
  return matches;
}

/**
 * The winners-bracket champion meets the losers-bracket champion. If the
 * losers-bracket champion wins, both have lost once, so they play again.
 */
function grandFinal(size: number): Match[] {
  const rounds = Math.log2(size);
  const fromLosers =
    size >= 4 ? { winnerOf: losers(2 * (rounds - 1), 0) } : { loserOf: winners(1, 0) };
  return [
    { id: 'GF1', side: 'F', round: 1, slots: [{ winnerOf: winners(rounds, 0) }, fromLosers] },
    { id: 'GF2', side: 'F', round: 2, slots: [{ winnerOf: 'GF1' }, { loserOf: 'GF1' }], reset: true },
  ];
}

const winners = (round: number, index: number) => `W${round}-${index + 1}`;
const losers = (round: number, index: number) => `L${round}-${index + 1}`;
