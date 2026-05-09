import { resolve, type MatchView, type Views } from '../bracket/resolve';
import type { Side } from '../bracket/types';
import type { PlayerId } from '../players';
import type { Tournament } from '../tournament';
import { h } from './dom';

export interface BracketViewOptions {
  names: Map<PlayerId, string>;
  /** Match numbers by id, to say where an undecided player comes from. */
  numbers?: Map<string, number>;
  /** Called when someone taps a player in a match that is ready: that player won. */
  onPick?: (view: MatchView, winner: PlayerId) => void;
  /** Called to undo a result; only offered where canUndo says so. */
  onUndo?: (view: MatchView) => void;
  canUndo?: (view: MatchView) => boolean;
}

/** Draws the winners bracket, losers bracket and grand final. */
export function bracketView(tournament: Tournament, options: BracketViewOptions): HTMLElement {
  const views = resolve(tournament.bracket);
  options = { ...options, numbers: new Map(tournament.bracket.matches.map((m) => [m.id, m.number])) };
  return h(
    'div',
    { class: 'bracket' },
    side(views, 'W', 'Winners bracket', options),
    side(views, 'L', 'Losers bracket', options),
    side(views, 'F', 'Final', options),
  );
}

function side(views: Views, which: Side, title: string, options: BracketViewOptions): HTMLElement | null {
  const shown = [...views.values()].filter((v) => v.match.side === which && isShown(v));
  if (shown.length === 0) return null;
  const rounds = [...new Set(shown.map((v) => v.match.round))].sort((a, b) => a - b);
  const last = Math.max(...[...views.values()].filter((v) => v.match.side === which).map((v) => v.match.round));
  return h(
    'section',
    { class: `bracket-side side-${which}` },
    h('h2', null, title),
    h(
      'div',
      { class: 'rounds' },
      rounds.map((round) =>
        h(
          'div',
          { class: 'round' },
          h('h3', null, roundName(which, round, last)),
          h(
            'div',
            { class: 'round-matches' },
            shown.filter((v) => v.match.round === round).map((v) => matchCard(v, options)),
          ),
        ),
      ),
    ),
  );
}

/** The reset is only shown once it's needed. */
function isShown(view: MatchView): boolean {
  if (view.match.reset) return view.state === 'ready' || view.state === 'done';
  return true;
}

export function roundName(which: Side, round: number, last: number): string {
  if (!Number.isInteger(round)) return 'Extra games';
  if (which === 'F') return round === 1 ? 'Grand final' : 'Reset';
  if (which === 'L') return round === last ? 'Losers final' : `Losers round ${round}`;
  if (round === last) return 'Winners final';
  return `Round ${round}`;
}

function matchCard(view: MatchView, options: BracketViewOptions): HTMLElement {
  const undoable = view.state === 'done' && options.onUndo && options.canUndo?.(view);
  return h(
    'div',
    { class: `match state-${view.state}`, 'data-match': view.match.id },
    h(
      'div',
      { class: 'match-head' },
      h('span', null, `Match ${view.match.number}`),
      undoable &&
        h('button', { class: 'undo', onclick: () => options.onUndo!(view), title: 'Undo this result' }, 'Undo'),
    ),
    view.players.map((player, i) => slot(view, player, i, options)),
  );
}

function slot(view: MatchView, player: PlayerId | undefined, index: number, options: BracketViewOptions): HTMLElement {
  if (player === undefined) return h('div', { class: 'slot empty' }, comesFrom(view, index, options));
  const name = options.names.get(player) ?? '?';
  if (view.state === 'ready' && options.onPick) {
    return h(
      'button',
      { class: 'slot pick-winner', onclick: () => options.onPick!(view, player), title: `${name} won` },
      h('span', { class: 'name' }, name),
    );
  }
  const won = view.winner === player;
  const lost = view.state === 'done' && view.loser === player;
  return h(
    'div',
    { class: `slot${won ? ' won' : ''}${lost ? ' lost' : ''}` },
    h('span', { class: 'name' }, name),
    won && view.state === 'done' ? h('span', { class: 'tick', 'aria-label': 'won' }, '✓') : null,
  );
}

/** "Winner of match 3" or "Loser of match 5" for a spot that isn't decided yet. */
function comesFrom(view: MatchView, index: number, options: BracketViewOptions): string {
  const source = view.match.slots[index];
  if ('winnerOf' in source) return `Winner of match ${options.numbers?.get(source.winnerOf) ?? '?'}`;
  if ('loserOf' in source) return `Loser of match ${options.numbers?.get(source.loserOf) ?? '?'}`;
  return '—';
}
