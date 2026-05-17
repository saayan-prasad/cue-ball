import { resolve, type MatchView, type Views } from '../bracket/resolve';
import type { Side } from '../bracket/types';
import type { PlayerId } from '../players';
import type { Tournament } from '../tournament';
import { h } from './dom';
import { layoutTree } from './treeLayout';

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

// Card and gap sizes in pixels; the CSS for .tree uses the same numbers.
const CARD_WIDTH = 190;
const COLUMN_GAP = 44;
const HEAD = 24;
const SLOT = 40;
const CARD_HEIGHT = HEAD + 2 * SLOT;
const ROW = CARD_HEIGHT + 18;
const TITLES = 28;

function side(views: Views, which: Side, title: string, options: BracketViewOptions): HTMLElement | null {
  const shown = [...views.values()].filter((v) => v.match.side === which && isShown(v));
  if (shown.length === 0) return null;
  const last = Math.max(...[...views.values()].filter((v) => v.match.side === which).map((v) => v.match.round));
  const spots = layoutTree(shown.map((v) => v.match));
  const columns = Math.max(...[...spots.values()].map((s) => s.column)) + 1;
  const rows = Math.max(...[...spots.values()].map((s) => s.row)) + 1;
  const width = columns * CARD_WIDTH + (columns - 1) * COLUMN_GAP;
  const height = TITLES + rows * ROW;
  const left = (column: number) => column * (CARD_WIDTH + COLUMN_GAP);
  const top = (row: number) => TITLES + row * ROW;

  const rounds = [...new Set(shown.map((v) => v.match.round))].sort((a, b) => a - b);
  const titles = rounds.map((round, column) =>
    h('h3', { class: 'round-title', style: `left:${left(column)}px;width:${CARD_WIDTH}px` }, roundName(which, round, last)),
  );

  // A line from each match to the spot its winner goes to in the next match.
  const lines: string[] = [];
  for (const view of shown) {
    const to = spots.get(view.match.id)!;
    view.match.slots.forEach((source, i) => {
      const from = 'winnerOf' in source ? spots.get(source.winnerOf) : undefined;
      if (!from) return;
      const x1 = left(from.column) + CARD_WIDTH;
      const y1 = top(from.row) + HEAD + SLOT;
      const x2 = left(to.column);
      const y2 = top(to.row) + HEAD + SLOT * (i + 0.5);
      const xm = x2 - COLUMN_GAP / 2;
      lines.push(`M${x1} ${y1}H${xm}V${y2}H${x2}`);
    });
  }
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'tree-lines');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  for (const d of lines) {
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', d);
    svg.append(path);
  }

  const cards = shown.map((view) => {
    const spot = spots.get(view.match.id)!;
    const card = matchCard(view, options);
    card.style.left = `${left(spot.column)}px`;
    card.style.top = `${top(spot.row)}px`;
    return card;
  });

  return h(
    'section',
    { class: `bracket-side side-${which}` },
    h('h2', null, title),
    h(
      'div',
      { class: 'tree-scroll' },
      h('div', { class: 'tree', style: `width:${width}px;height:${height}px` }, svg, titles, cards),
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
