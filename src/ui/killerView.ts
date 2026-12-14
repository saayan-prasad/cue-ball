import { ordinal } from '../bracket/standings';
import { killerStandings, type KillerState, type Shot } from '../killer';
import type { PlayerId } from '../players';
import type { KillerTournament } from '../tournament';
import { h } from './dom';

/** How each shot is shown in a player's row, and read out to screen readers. */
const marks: Record<Shot, { mark: string; label: string }> = {
  keep: { mark: '✓', label: 'kept a life' },
  lose: { mark: '−', label: 'lost a life' },
  gain: { mark: '+', label: 'gained a life' },
};

/** Hearts for a few lives, a number beside one heart for many. */
function lives(n: number): HTMLElement {
  return h('span', { class: 'lives', 'aria-label': `${n} ${n === 1 ? 'life' : 'lives'}` }, n <= 5 ? '♥'.repeat(n) : `♥ ${n}`);
}

/**
 * Everyone in a game of Killer: those still in first, in shooting order,
 * with their lives; then those out, best placed first. Each row has the
 * shots they've taken.
 */
export function killerList(t: KillerTournament, state: KillerState, names: Map<PlayerId, string>): HTMLElement {
  const places = new Map((killerStandings(state) ?? []).map((s) => [s.players[0], s.place]));
  const still = t.players.filter((p) => state.lives.get(p)! > 0);
  const out = [...state.out].reverse();
  const row = (player: PlayerId) => {
    const left = state.lives.get(player)!;
    const place = places.get(player);
    const shots = state.turns.filter((turn) => turn.player === player);
    return h(
      'li',
      { class: `killer-player${state.turn === player ? ' turn' : ''}${left <= 0 ? ' out' : ''}` },
      h('span', { class: 'name' }, names.get(player) ?? '?'),
      left > 0 ? lives(left) : h('span', { class: 'muted' }, place ? `Out · ${ordinal(place)}` : 'Out'),
      shots.length > 0 &&
        h(
          'span',
          { class: 'shots' },
          shots.map((turn) =>
            h('span', { class: `shot shot-${turn.shot}`, title: `Round ${turn.round}: ${marks[turn.shot].label}` }, marks[turn.shot].mark),
          ),
        ),
    );
  };
  return h('ol', { class: 'killer-players' }, [...still, ...out].map(row));
}
