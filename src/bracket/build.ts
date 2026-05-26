import type { PlayerId } from '../players';
import { treeRows } from './order';
import type { Bracket, LateLoser, Match, MatchId, Side, Source } from './types';

/**
 * Builds a double-elimination bracket for players in the given order (shuffle
 * them first for a random draw).
 *
 * Every round pairs up as many players as it can. With an odd number, one
 * player waits and goes straight into the next round, where they play first,
 * so nobody waits twice in a row. Five players make two games with one
 * waiting, not a bracket of eight with three byes.
 */
export function buildBracket(players: readonly PlayerId[], lateLosers: readonly LateLoser[] = []): Bracket {
  if (players.length < 2) throw new Error('A tournament needs at least two players.');
  const everyone = [...players, ...lateLosers.map((l) => l.player)];
  if (new Set(everyone).size !== everyone.length) throw new Error('A player is in the draw twice.');

  const b = new Builder();

  // Winners bracket: keep pairing until one player is left.
  const dropsByRound: Source[][] = [];
  let alive: Source[] = players.map((seat) => ({ seat }));
  for (let round = 1; alive.length > 1; round++) {
    const { next, losers } = b.pairUp('W', round, alive);
    dropsByRound.push(losers);
    alive = next;
  }
  const winnersChampion = alive[0];
  for (const late of lateLosers) {
    const drops = dropsByRound[late.round - 1];
    if (!drops) throw new Error(`There is no winners round ${late.round} for a late player to join.`);
    drops.push({ seat: late.player });
  }

  const losersChampion = losersBracket(b, dropsByRound);
  b.add('F', 1, winnersChampion, losersChampion, 'GF1');
  b.add('F', 2, { winnerOf: 'GF1' }, { loserOf: 'GF1' }, 'GF2').reset = true;
  return { matches: numberInTreeOrder(b.matches), results: [] };
}

/**
 * Numbers the matches the way they are drawn: winners bracket, then losers
 * bracket, then the final; round by round; top to bottom within a round.
 */
function numberInTreeOrder(matches: Match[]): Match[] {
  const sides: Side[] = ['W', 'L', 'F'];
  const ordered = sides.flatMap((side) => {
    const own = matches.filter((m) => m.side === side);
    const rows = treeRows(own);
    return own.sort((a, b) => a.round - b.round || rows.get(a.id)! - rows.get(b.id)!);
  });
  return ordered.map((m, i) => ({ ...m, number: i + 1 }));
}

/**
 * The losers bracket takes the players who lose in each winners round. It
 * alternates between rounds where those players come in and face the losers
 * bracket's survivors, and rounds where the survivors play each other, which
 * keep the number of survivors close to the number coming in next.
 */
function losersBracket(b: Builder, dropsByRound: Source[][]): Source {
  let survivors: Source[] = [];
  let round = 1;
  dropsByRound.forEach((drops, r) => {
    if (survivors.length === 0) {
      survivors = drops;
    } else {
      // Newcomers come in reversed, so two players who just met are kept apart.
      const incoming = [...drops].reverse();
      const pairs = Math.min(survivors.length, incoming.length);
      const winners: Source[] = [];
      for (let i = 0; i < pairs; i++) {
        winners.push({ winnerOf: b.add('L', round, survivors[i], incoming[i]).id });
      }
      // Anyone left over waits, and plays first next round.
      survivors = [...survivors.slice(pairs), ...incoming.slice(pairs), ...winners];
      round++;
    }
    const nextIn = dropsByRound[r + 1]?.length ?? 1;
    while (survivors.length > nextIn) {
      survivors = b.pairUp('L', round, survivors).next;
      round++;
    }
  });
  return survivors[0];
}

class Builder {
  matches: Match[] = [];
  private counts = new Map<string, number>();

  add(side: Side, round: number, a: Source, b: Source, id?: MatchId): Match {
    const key = `${side}${round}`;
    const index = (this.counts.get(key) ?? 0) + 1;
    this.counts.set(key, index);
    const match: Match = { id: id ?? `${key}-${index}`, number: this.matches.length + 1, side, round, slots: [a, b] };
    this.matches.push(match);
    return match;
  }

  /** Pairs neighbours; with an odd number the last one waits and goes first next round. */
  pairUp(side: Side, round: number, sources: Source[]): { next: Source[]; losers: Source[] } {
    const winners: Source[] = [];
    const losers: Source[] = [];
    for (let i = 0; i + 1 < sources.length; i += 2) {
      const match = this.add(side, round, sources[i], sources[i + 1]);
      winners.push({ winnerOf: match.id });
      losers.push({ loserOf: match.id });
    }
    const waiting = sources.length % 2 ? [sources[sources.length - 1]] : [];
    return { next: [...waiting, ...winners], losers };
  }
}
