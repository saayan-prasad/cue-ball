import type { PlayerId } from '../players';
import { champion, isDecided, type Views } from './resolve';

export interface Standing {
  /** 1 for the winner; players knocked out in the same round share a place. */
  place: number;
  players: PlayerId[];
}

/**
 * Final places once the tournament is over: the winner, the runner-up, then
 * everyone else by how far they got in the losers bracket.
 */
export function standings(views: Views): Standing[] | undefined {
  const winner = champion(views);
  if (!winner) return undefined;
  const all = [...views.values()];
  const finals = all.filter((v) => v.match.side === 'F' && isDecided(v));
  const decider = finals.find((v) => v.match.reset) ?? finals[0];

  const groups: PlayerId[][] = [[winner], [decider.loser!]];
  const byRound = new Map<number, PlayerId[]>();
  for (const v of all) {
    if (v.match.side !== 'L' || !isDecided(v)) continue;
    byRound.set(v.match.round, [...(byRound.get(v.match.round) ?? []), v.loser!]);
  }
  for (const round of [...byRound.keys()].sort((a, b) => b - a)) groups.push(byRound.get(round)!);

  let place = 1;
  return groups.map((players) => {
    const standing = { place, players };
    place += players.length;
    return standing;
  });
}

/** The places shown when a tournament is over: the top three. */
export function podium(list: Standing[]): Standing[] {
  return list.filter((s) => s.place <= 3);
}

/** "1st", "2nd", "3rd", "4th", ... */
export function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}
