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

/**
 * Draws the winners bracket with the losers bracket under it, and the grand
 * final to the right of both, level between the two bracket finals.
 */
export function bracketView(tournament: Tournament, options: BracketViewOptions): HTMLElement {
  const views = resolve(tournament.bracket);
  options = { ...options, numbers: new Map(tournament.bracket.matches.map((m) => [m.id, m.number])) };

  const winners = sideBlock(views, 'W', 'Winners bracket', 0, 0);
  const losers = sideBlock(views, 'L', 'Losers bracket', 0, winners ? winners.height + SIDE_GAP : 0);
  const blocks = [winners, losers].filter((b): b is Block => b !== null);
  const leftWidth = Math.max(0, ...blocks.map((b) => b.width));
  const placedSoFar = blocks.flatMap((b) => b.placed);

  // Line the first grand final up between the two matches that feed it.
  const firstFinal = [...views.values()].find((v) => v.match.side === 'F' && !v.match.reset);
  const feeders = (firstFinal?.match.slots ?? []).flatMap((source) => {
    const id = 'winnerOf' in source ? source.winnerOf : 'loserOf' in source ? source.loserOf : undefined;
    const card = placedSoFar.find((p) => p.view.match.id === id);
    return card ? [card] : [];
  });
  const middle = feeders.length
    ? feeders.reduce((sum, card) => sum + card.y + CARD_HEIGHT / 2, 0) / feeders.length
    : CARD_HEIGHT / 2;
  const finalTop = Math.max(0, middle - CARD_HEIGHT / 2 - SIDE_TITLE - TITLES);
  const final = sideBlock(views, 'F', 'Final', leftWidth + FINAL_GAP, finalTop);
  if (final) blocks.push(final);

  // Arrows from the two bracket finals into the grand final.
  const lines = blocks.flatMap((b) => b.lines);
  const finalCard = final?.placed.find((p) => !p.view.match.reset);
  if (finalCard) {
    finalCard.view.match.slots.forEach((source, i) => {
      const id = 'winnerOf' in source ? source.winnerOf : 'loserOf' in source ? source.loserOf : undefined;
      const from = placedSoFar.find((p) => p.view.match.id === id);
      if (from) lines.push(elbow(from.x + CARD_WIDTH, from.y + HEAD + SLOT, finalCard.x - 2, finalCard.y + HEAD + SLOT * (i + 0.5)));
    });
  }

  const width = Math.max(...blocks.map((b) => b.x + b.width));
  const height = Math.max(...blocks.map((b) => b.y + b.height));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'tree-lines');
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  svg.innerHTML =
    '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">' +
    '<path d="M0 0L10 5L0 10z"/></marker></defs>';
  for (const d of lines) svg.append(svgPath(d));

  return h(
    'div',
    { class: 'bracket tree-scroll' },
    h(
      'div',
      { class: 'tree', style: `width:${width}px;height:${height}px` },
      svg,
      blocks.flatMap((b) => b.labels),
      blocks.flatMap((b) =>
        b.placed.map((p) => {
          const card = matchCard(p.view, options);
          card.style.left = `${p.x}px`;
          card.style.top = `${p.y}px`;
          return card;
        }),
      ),
    ),
  );
}

// Card and gap sizes in pixels; the CSS for .tree uses the same numbers.
const CARD_WIDTH = 190;
const COLUMN_GAP = 44;
const HEAD = 24;
const SLOT = 40;
const CARD_HEIGHT = HEAD + 2 * SLOT;
const ROW = CARD_HEIGHT + 18;
const SIDE_TITLE = 34;
const TITLES = 26;
const SIDE_GAP = 36;
const FINAL_GAP = 80;

interface Placed {
  view: MatchView;
  x: number;
  y: number;
}

interface Block {
  x: number;
  y: number;
  width: number;
  height: number;
  placed: Placed[];
  labels: HTMLElement[];
  lines: string[];
}

/** A line ending in an arrowhead. */
function svgPath(d: string): SVGPathElement {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', d);
  path.setAttribute('marker-end', 'url(#arrow)');
  return path;
}

/** A horizontal line out, a vertical one, then into the target. */
function elbow(x1: number, y1: number, x2: number, y2: number): string {
  const xm = x2 - COLUMN_GAP / 2;
  return `M${x1} ${y1}H${xm}V${y2}H${x2}`;
}

/** Lays out one bracket as a tree, with its top-left corner at (x, y). */
function sideBlock(views: Views, which: Side, title: string, x: number, y: number): Block | null {
  const shown = [...views.values()].filter((v) => v.match.side === which && isShown(v));
  if (shown.length === 0) return null;
  const last = Math.max(...[...views.values()].filter((v) => v.match.side === which).map((v) => v.match.round));
  const spots = layoutTree(shown.map((v) => v.match));
  const columns = Math.max(...[...spots.values()].map((s) => s.column)) + 1;
  const rows = Math.max(...[...spots.values()].map((s) => s.row)) + 1;
  const left = (column: number) => x + column * (CARD_WIDTH + COLUMN_GAP);
  const top = (row: number) => y + SIDE_TITLE + TITLES + row * ROW;

  const rounds = [...new Set(shown.map((v) => v.match.round))].sort((a, b) => a - b);
  const labels = [
    h('h2', { class: 'side-title', style: `left:${x}px;top:${y}px` }, title),
    ...rounds.map((round, column) =>
      h(
        'h3',
        { class: 'round-title', style: `left:${left(column)}px;top:${y + SIDE_TITLE}px;width:${CARD_WIDTH}px` },
        roundName(which, round, last),
      ),
    ),
  ];

  const placed = shown.map((view) => {
    const spot = spots.get(view.match.id)!;
    return { view, x: left(spot.column), y: top(spot.row) };
  });

  // An arrow from each match to the spot its winner goes to in the next match.
  const lines: string[] = [];
  for (const to of placed) {
    to.view.match.slots.forEach((source, i) => {
      const from = 'winnerOf' in source ? placed.find((p) => p.view.match.id === source.winnerOf) : undefined;
      if (from) lines.push(elbow(from.x + CARD_WIDTH, from.y + HEAD + SLOT, to.x - 2, to.y + HEAD + SLOT * (i + 0.5)));
    });
  }

  return {
    x,
    y,
    width: columns * CARD_WIDTH + (columns - 1) * COLUMN_GAP,
    height: SIDE_TITLE + TITLES + rows * ROW,
    placed,
    labels,
    lines,
  };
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
      view.state === 'ready' && h('span', { class: 'ready-label' }, 'Ready to play'),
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
  const lost = (view.state === 'done' || view.state === 'forfeit') && view.loser === player;
  const left = view.state === 'forfeit' && view.loser === player;
  return h(
    'div',
    { class: `slot${won ? ' won' : ''}${lost ? ' lost' : ''}` },
    h('span', { class: 'name' }, name),
    won && view.state === 'done' ? h('span', { class: 'tick', 'aria-label': 'won' }, '✓') : null,
    left ? h('span', { class: 'note' }, 'withdrew') : null,
  );
}

/** "Winner of match 3" or "Loser of match 5" for a spot that isn't decided yet. */
function comesFrom(view: MatchView, index: number, options: BracketViewOptions): string {
  const source = view.match.slots[index];
  if ('winnerOf' in source) return `Winner of match ${options.numbers?.get(source.winnerOf) ?? '?'}`;
  if ('loserOf' in source) return `Loser of match ${options.numbers?.get(source.loserOf) ?? '?'}`;
  return '—';
}
