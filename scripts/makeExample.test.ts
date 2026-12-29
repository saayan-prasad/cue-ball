// Makes src/example/league.json, the example league anyone can look around:
// made-up players, ten weeks of tournaments and games of Killer between them, played
// with the app's own code. Run with `npm run make:example`; the same file comes out every time.
import { writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import { addToLosers, addToWinners } from '../src/bracket/late';
import { isConsistent, recordResult, resolve, stillIn, withdraw } from '../src/bracket/resolve';
import type { ExampleData } from '../src/example';
import { createKiller, killerState, shoot } from '../src/killer';
import { finish, markEnd } from '../src/lock';
import type { Player } from '../src/players';
import { defaultName, everyone, shuffled, type BracketTournament, type KillerTournament, type Tournament } from '../src/tournament';
import { layoutTree } from '../src/ui/treeLayout';
import type { MatchView } from '../src/bracket/resolve';

let seed = 4242;
const random = () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const normal = () => Math.sqrt(-2 * Math.log(random() + 1e-12)) * Math.cos(2 * Math.PI * random());

const NAMES = ['Ada', 'Bruno', 'Chloe', 'Dev', 'Elif', 'Finn', 'Grace', 'Hugo', 'Isla', 'Jonas', 'Kemi', 'Liam', 'Maya', 'Nico', 'Olga', 'Pete'];
const WEEKS = 10;
const LAST = Date.UTC(2026, 11, 8, 19, 30); // a Tuesday evening
const WEEK = 7 * 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;
// The app's own name for a night, "Tuesday 8 December 2026", for its date in UTC, wherever this runs.
const dayOf = (at: number) => {
  const day = new Date(at);
  return defaultName(new Date(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 12));
};

it('makes the example league', () => {
  const id = (name: string) => `ex-${name.toLowerCase()}`;
  const skill = new Map(NAMES.map((n) => [id(n), 110 * normal()]));
  const beats = (a: string, b: string) => random() < 1 / (1 + 2 ** (-(skill.get(a)! - skill.get(b)!) / 100));
  const tournaments: Tournament[] = [];
  const firstSeen = new Map<string, number>();

  for (let w = 0; w < WEEKS; w++) {
    const start = LAST - (WEEKS - 1 - w) * WEEK;
    const last = w === WEEKS - 1;
    const tonight = shuffled(NAMES, random).slice(0, 8 + Math.floor(random() * 5)).map(id);
    const spare = NAMES.map(id).filter((p) => !tonight.includes(p));
    let t: BracketTournament = {
      id: `example-${w + 1}`,
      name: dayOf(start),
      createdAt: start,
      players: tonight,
      bracket: buildBracket(tonight),
    };
    let clock = start;
    // A few weeks show the less common things: someone late, someone leaving.
    const lateWinners = w === 2 || w === 7 ? 1 : -1;
    const lateLosers = w === 5 ? 5 : -1;
    const leaving = w === 4 ? 6 : -1;
    // The latest tournament is still being played, to show a live bracket.
    const stopAfter = last ? 9 : Infinity;

    for (let game = 0; game < stopAfter; game++) {
      if (game === lateWinners && spare.length) {
        const added = addToWinners(t.bracket, t.players, spare.shift()!, t.lateLosers ?? []);
        if (added) t = { ...t, players: added.draw, bracket: added.bracket };
      }
      if (game === lateLosers && spare.length) {
        const added = addToLosers(t.bracket, t.players, spare.shift()!, t.lateLosers ?? []);
        if (added) t = { ...t, lateLosers: added.lateLosers, bracket: added.bracket };
      }
      if (game === leaving) t = { ...t, bracket: withdraw(t.bracket, stillIn(t.bracket, everyone(t))[0]) };
      const views = [...resolve(t.bracket).values()];
      // In the live one, the top-left game stays unplayed: it's the first thing
      // people see, so they can try recording a winner straight away.
      const topLeft = last ? topLeftGame(views) : undefined;
      const ready = views.filter((v) => v.state === 'ready' && v !== topLeft);
      if (ready.length === 0) break;
      const match = ready[Math.floor(random() * ready.length)];
      const [a, b] = match.players as [string, string];
      clock += (10 + Math.floor(random() * 15)) * MINUTE;
      t = { ...t, bracket: recordResult(t.bracket, match.match.id, beats(a, b) ? a : b, clock) };
    }
    expect(isConsistent(t.bracket)).toBe(true);
    // Ended with its last game; the live one hasn't.
    t = markEnd(t, clock);
    if (!last) t = finish(t, clock + 5 * MINUTE);
    tournaments.push(t);
  }

  // Games of Killer, spread through the weeks: most Tuesdays one after the
  // tournament, some nights one before it or two in a row, and a couple of
  // Thursdays with only Killer. The last Tuesday has one still being played.
  // Better players pot more. Names keep the day the night started on.
  type Game = { week: number; when: 'before' | 'after' | 'again' | 'thursday' | 'live'; lives: number };
  const games: Game[] = [
    { week: 0, when: 'after', lives: 3 },
    { week: 1, when: 'before', lives: 3 },
    { week: 2, when: 'after', lives: 3 },
    { week: 2, when: 'again', lives: 2 },
    { week: 3, when: 'after', lives: 3 },
    { week: 3, when: 'thursday', lives: 4 },
    { week: 4, when: 'before', lives: 3 },
    { week: 5, when: 'after', lives: 3 },
    { week: 6, when: 'after', lives: 3 },
    { week: 6, when: 'again', lives: 5 },
    { week: 7, when: 'thursday', lives: 3 },
    { week: 8, when: 'after', lives: 4 },
    { week: 8, when: 'again', lives: 3 },
    { week: 9, when: 'before', lives: 3 },
    { week: 9, when: 'live', lives: 3 },
  ];
  const SHOT = 25 * 1000; // about how long a shot takes
  let previousEnd = 0;
  const killers: KillerTournament[] = [];
  games.forEach(({ week, when, lives }, n) => {
    const night = tournaments[week];
    const thursday = night.createdAt + 2 * 24 * 60 * MINUTE + 30 * MINUTE;
    const from = when === 'thursday' ? NAMES.map(id) : everyone(night);
    const tonight = shuffled(from, random).slice(0, 5 + Math.floor(random() * 6));
    let game = { ...createKiller('', tonight, lives, 0), id: `example-killer-${n + 1}` };
    // The live one stops part-way, with a few players out.
    const stopAt = when === 'live' ? 18 : Infinity;
    for (let state = killerState(game); state.winner === undefined && game.shots.length < stopAt; state = killerState(game)) {
      const pots = random() < 1 / (1 + 2 ** (-(skill.get(state.turn!)! + 60) / 100));
      const shot = !pots ? 'lose' : random() < 0.15 ? 'gain' : 'keep';
      game = shoot(game, shot, game.shots.length);
    }
    const length = game.shots.length * SHOT;
    const start =
      when === 'before' ? night.createdAt - 5 * MINUTE - length
      : when === 'after' ? night.endedAt! + 10 * MINUTE
      : when === 'again' ? previousEnd + 5 * MINUTE
      : when === 'thursday' ? thursday
      : night.createdAt + 30 * MINUTE;
    const name = `${dayOf(when === 'thursday' ? thursday : night.createdAt)} · Killer${when === 'again' || when === 'live' ? ' 2' : ''}`;
    game = { ...game, name, createdAt: start };
    previousEnd = start + length;
    killers.push(when === 'live' ? game : finish(markEnd(game, previousEnd), previousEnd + 5 * MINUTE));
  });
  expect(killerState(killers.at(-1)!).winner).toBeUndefined();
  tournaments.push(...killers);
  tournaments.sort((a, b) => a.createdAt - b.createdAt);
  for (const t of tournaments) for (const p of everyone(t)) firstSeen.set(p, Math.min(firstSeen.get(p) ?? Infinity, t.createdAt));

  const players: Player[] = NAMES.map((n) => ({ id: id(n), name: n, hidden: false, createdAt: firstSeen.get(id(n)) ?? LAST }));
  const data: ExampleData = { venue: 'The Corner Bar (an example)', players, tournaments };
  writeFileSync('src/example/league.json', JSON.stringify(data) + '\n');
  expect(tournaments.filter((t) => t.locked)).toHaveLength(WEEKS - 1 + 14);
});

/** The winners bracket's game drawn in the top-left corner (as bracketView lays it out). */
function topLeftGame(views: MatchView[]): MatchView | undefined {
  const winners = views.filter((v) => v.match.side === 'W');
  const spots = layoutTree(winners.map((v) => v.match));
  const first = (v: MatchView) => spots.get(v.match.id) ?? { column: Infinity, row: Infinity };
  return [...winners].sort((a, b) => first(a).column - first(b).column || first(a).row - first(b).row)[0];
}
