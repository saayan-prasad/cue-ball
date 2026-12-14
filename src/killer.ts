import type { Standing } from './bracket/standings';
import type { PlayerId } from './players';
import type { KillerTournament } from './tournament';

// Killer: everyone takes turns at the table in the same order, each starting
// with a few lives. A shot keeps a life, loses one or gains one (there is no
// most). Lose them all and you're out; the last player left wins.

/** What one shot did to the shooter's lives. */
export type Shot = 'keep' | 'lose' | 'gain';

/** Lives each player starts with, unless the game says otherwise. */
export const START_LIVES = 3;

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
