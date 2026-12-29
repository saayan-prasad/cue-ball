import type { Standing } from './bracket/standings';
import { newId } from './ids';
import type { PlayerId } from './players';
import { defaultName, type KillerTournament } from './tournament';

// Killer: everyone takes turns at the table in the same order, each starting
// with a few lives. A shot keeps a life, loses one or gains one (there is no
// most). Lose them all and you're out; the last player left wins.

/** What one shot did to the shooter's lives. */
export type Shot = 'keep' | 'lose' | 'gain';

/** Lives each player starts with, unless the game says otherwise. */
export const START_LIVES = 3;
/** The most lives a game can start with. */
export const MOST_LIVES = 20;

/** Why a number typed for lives each can't be used, or null. */
export function livesProblem(text: string): string | null {
  const lives = Number(text.trim());
  return text.trim() && Number.isInteger(lives) && lives >= 1 && lives <= MOST_LIVES
    ? null
    : `Lives each must be a whole number from 1 to ${MOST_LIVES}.`;
}

export interface Turn {
  player: PlayerId;
  shot: Shot;
  /** Counted from 1: a round ends when the turn goes back to the top of the order. */
  round: number;
}

/** Where a game stands, worked out from its shots. */
export interface KillerState {
  lives: Map<PlayerId, number>;
  /** Whose shot it is; none once someone has won. */
  turn?: PlayerId;
  /** The round being played (or last played, once it's over). */
  round: number;
  /** Every shot so far, in order, with who took it. */
  turns: Turn[];
  /** Those who are out, in the order they went out. */
  out: PlayerId[];
  winner?: PlayerId;
}

/** What a shot does to a number of lives. */
const change: Record<Shot, number> = { keep: 0, lose: -1, gain: 1 };

/**
 * Plays the shots through from the start: like the brackets' results, only
 * the shots are saved and everything else follows from them. The turn goes
 * down `order`, skipping those who are out, and back to the top.
 */
export function play(order: readonly PlayerId[], lives: number, shots: readonly Shot[]): KillerState {
  const left = new Map(order.map((p) => [p, lives]));
  const alive = () => order.filter((p) => left.get(p)! > 0);
  const turns: Turn[] = [];
  const out: PlayerId[] = [];
  let winner = order.length === 1 ? order[0] : undefined;
  let at = 0;
  let round = 1;
  for (const shot of shots) {
    if (winner !== undefined) break;
    const player = order[at];
    const now = left.get(player)! + change[shot];
    left.set(player, now);
    turns.push({ player, shot, round });
    if (now <= 0) out.push(player);
    const standing = alive();
    if (standing.length === 1) {
      winner = standing[0];
      break;
    }
    let next = at;
    do next = (next + 1) % order.length;
    while (left.get(order[next])! <= 0);
    if (next <= at) round++;
    at = next;
  }
  return { lives: left, turn: winner === undefined ? order[at] : undefined, round, turns, out, winner };
}

/** Starts a game with the players shooting in the order given. */
export function createKiller(name: string, players: readonly PlayerId[], lives = START_LIVES, now = Date.now()): KillerTournament {
  if (players.length < 2) throw new Error('A game needs at least two players.');
  if (!Number.isInteger(lives) || lives < 1) throw new Error('Everyone needs at least one life.');
  return {
    kind: 'killer',
    id: newId(),
    name: name.trim() || defaultName(new Date(now)),
    createdAt: now,
    players: [...players],
    lives,
    shots: [],
  };
}

/**
 * Records the shot of whoever's turn it is. `seen` is how many shots the
 * phone recording it had seen: if someone else recorded one meanwhile, it
 * would land on the wrong player, so it's refused.
 */
export function shoot(t: KillerTournament, shot: Shot, seen: number): KillerTournament {
  if (t.shots.length > seen) throw new Error('Someone else just recorded a shot. Check whose turn it is and try again.');
  if (t.shots.length < seen) throw new Error('A shot was just taken back on another phone. Check whose turn it is and try again.');
  if (killerState(t).winner !== undefined) throw new Error('The game is over.');
  return { ...t, shots: [...t.shots, shot] };
}

/** Takes back the last shot, if it's still the last one the phone saw. */
export function undoShot(t: KillerTournament, seen: number): KillerTournament {
  if (t.shots.length < seen) throw new Error('That shot was already taken back on another phone.');
  if (t.shots.length !== seen) throw new Error('Someone else just recorded a shot. Check and try again.');
  return { ...t, shots: t.shots.slice(0, -1) };
}

/** Where a Killer tournament stands. */
export function killerState(t: KillerTournament): KillerState {
  return play(t.players, t.lives, t.shots);
}

/**
 * Final places once someone has won: the winner, then the others from the
 * last out to the first. Only one player goes out on a shot, so no one shares
 * a place.
 */
export function killerStandings(state: KillerState): Standing[] | undefined {
  if (state.winner === undefined) return undefined;
  return [state.winner, ...[...state.out].reverse()].map((player, i) => ({ place: i + 1, players: [player] }));
}

/** Everyone in the order they finished, the winner first: what ratings go by. */
export function finishingOrder(state: KillerState): PlayerId[] | undefined {
  return killerStandings(state)?.map((s) => s.players[0]);
}
