import { resolve, type MatchView, type Views } from '../bracket/resolve';
import type { Side } from '../bracket/types';
import type { PlayerId } from '../players';
import type { Tournament } from '../tournament';
import { h } from './dom';

export interface BracketViewOptions {
  names: Map<PlayerId, string>;
  /** Called when someone taps a player in a match that is ready: that player won. */
  onPick?: (view: MatchView, winner: PlayerId) => void;
  /** Called to undo a result; only offered where canUndo says so. */
  onUndo?: (view: MatchView) => void;
  canUndo?: (view: MatchView) => boolean;
}

/** Draws the winners bracket, losers bracket and grand final. */
export function bracketView(tournament: Tournament, options: BracketViewOptions): HTMLElement {
  const views = resolve(tournament.bracket);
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

/** Bye-only matches in the losers bracket are noise; the unneeded reset too. */
function isShown(view: MatchView): boolean {
  if (view.state === 'skipped') return false;
  if (view.match.side === 'L' && view.players.includes(null)) return false;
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
    view.players.map((player) => slot(view, player, options)),
    undoable &&
      h('button', { class: 'undo', onclick: () => options.onUndo!(view), title: 'Undo this result' }, 'Undo'),
  );
}

function slot(view: MatchView, player: PlayerId | null | undefined, options: BracketViewOptions): HTMLElement {
  if (player === undefined) return h('div', { class: 'slot empty' }, '—');
  if (player === null) return h('div', { class: 'slot bye' }, 'Bye');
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
