import { ordinal } from '../bracket/standings';
import { killerStandings, type KillerState, type Shot } from '../killer';
import type { PlayerId } from '../players';
import type { KillerTournament } from '../tournament';
import { h } from './dom';

/** How each shot is shown, and read out to screen readers. */
const marks: Record<Shot, { mark: string; label: string }> = {
  keep: { mark: '✓', label: 'kept a life' },
  lose: { mark: '−', label: 'lost a life' },
  gain: { mark: '+', label: 'gained a life' },
};

/** A shot's mark in a coloured circle: the theme's colour for keep, red for lose, green for gain. */
export function shotIcon(shot: Shot): HTMLElement {
  return h('span', { class: `shot shot-${shot}`, 'aria-hidden': 'true' }, marks[shot].mark);
}

/** Hearts for a few lives, a number beside one heart for many. */
function lives(n: number): HTMLElement {
  return h('span', { class: 'lives', 'aria-label': `${n} ${n === 1 ? 'life' : 'lives'}` }, n <= 5 ? '♥'.repeat(n) : `♥ ${n}`);
}

/**
 * Everyone in a game of Killer, like a scoresheet: on the left, those still
 * in, in shooting order, with their lives, then those out, best placed first;
 * on the right a column for each round, with what each shot did. The rounds
 * scroll sideways by themselves, opening at the latest.
 */
export function killerList(t: KillerTournament, state: KillerState, names: Map<PlayerId, string>): HTMLElement {
  const places = new Map((killerStandings(state) ?? []).map((s) => [s.players[0], s.place]));
  const still = t.players.filter((p) => state.lives.get(p)! > 0);
  const order = [...still, ...[...state.out].reverse()];
  const rounds = Array.from({ length: state.turns.length ? state.round : 0 }, (_, i) => i + 1);
  const shotIn = new Map(state.turns.map((turn) => [`${turn.player} ${turn.round}`, turn.shot]));

  const card = (player: PlayerId) => {
    const left = state.lives.get(player)!;
    const place = places.get(player);
    return h(
      'li',
      { class: `killer-player${state.turn === player ? ' turn' : ''}${left <= 0 ? ' out' : ''}` },
      h('span', { class: 'name' }, names.get(player) ?? '?'),
      left > 0 ? lives(left) : h('span', { class: 'muted small' }, place ? `Out · ${ordinal(place)}` : 'Out'),
    );
  };
  const cell = (player: PlayerId, round: number) => {
    const shot = shotIn.get(`${player} ${round}`);
    return h(
      'span',
      { class: 'killer-cell', title: shot ? `${names.get(player) ?? '?'}, round ${round}: ${marks[shot].label}` : undefined },
      shot && shotIcon(shot),
    );
  };

  const scroller = h(
    'div',
    { class: 'killer-rounds', 'aria-label': 'Shots, round by round' },
    h(
      'div',
      { class: 'killer-grid', style: `grid-template-columns: repeat(${rounds.length}, var(--killer-cell))` },
      rounds.map((r) => h('span', { class: 'killer-head' }, String(r))),
      order.map((p) => rounds.map((r) => cell(p, r))),
    ),
  );
  // The latest round in sight, once it's on the page.
  requestAnimationFrame(() => (scroller.scrollLeft = scroller.scrollWidth));
  return h(
    'div',
    { class: 'killer-board' },
    h('ol', { class: 'killer-players' }, h('li', { class: 'killer-head', 'aria-hidden': 'true' }, 'Players'), order.map(card)),
    rounds.length > 0 && scroller,
  );
}
