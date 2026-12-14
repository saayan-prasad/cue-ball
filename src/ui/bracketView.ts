import { resolve, type MatchView, type Views } from '../bracket/resolve';
import type { MatchId, Side } from '../bracket/types';
import type { PlayerId } from '../players';
import type { BracketTournament } from '../tournament';
import { h } from './dom';
import { packFrom } from './treeLayout';

export interface BracketViewOptions {
  names: Map<PlayerId, string>;
  /** Match numbers by id, to say where an undecided player comes from. */
  numbers?: Map<string, number>;
  /** Called when someone taps a player in a match that is ready: that player won. */
  onPick?: (view: MatchView, winner: PlayerId) => void;
  /** Called to undo a result; only offered where canUndo says so. */
  onUndo?: (view: MatchView) => void;
  canUndo?: (view: MatchView) => boolean;
  /**
   * Where the screen's left edge is on the bracket, at full size: the rounds
   * left of it are out of sight, so the rest are packed together. 'playing'
   * starts at the first round with a game to play. Leave it out to draw all of it.
   */
  from?: number | 'playing';
}

/**
 * Draws the winners bracket with the losers bracket under it, and the grand
 * final to the right of both, level between the two bracket finals.
 */
export function bracketView(tournament: BracketTournament, options: BracketViewOptions): HTMLElement {
  let views = resolve(tournament.bracket);
  options = { ...options, numbers: new Map(tournament.bracket.matches.map((m) => [m.id, m.number])) };

  let from = 0;
  let shape = layout(views, 0);
  if (options.from === 'playing') {
    const playing = [...views.values()].filter((v) => v.state === 'ready').map((v) => shape.cards.get(v.match.id)!.x);
    from = playing.length ? Math.min(...playing) : 0;
  } else from = options.from ?? 0;
  if (from > 0) shape = layout(views, from);

  const cards = new Map<MatchId, HTMLElement>();
  for (const [id] of shape.cards) cards.set(id, matchCard(views.get(id)!, options));
  const labels = new Map(shape.labels.map((label) => [label.key, h(label.tag, { class: label.class, style: label.width ? `width:${label.width}px` : '' }, label.text)]));
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'tree-lines');
  // A spot for each round to stop at when scrolling, one round at a time.
  const stops = shape.columns.map((x) => h('span', { class: 'round-stop', style: `left:${x}px` }));
  const tree = h('div', { class: 'tree' }, svg, stops, [...labels.values()], [...cards.values()]);

  const place = (at: Shape) => {
    tree.style.width = `${at.width}px`;
    tree.style.height = `${at.height}px`;
    for (const [id, spot] of at.cards) {
      const card = cards.get(id)!;
      card.style.left = `${spot.x}px`;
      card.style.top = `${spot.y}px`;
      card.style.transform = '';
    }
    for (const label of at.labels) {
      const el = labels.get(label.key)!;
      el.style.left = `${label.x}px`;
      el.style.top = `${label.y}px`;
      el.style.transform = '';
    }
    svg.setAttribute('width', String(at.width));
    svg.setAttribute('height', String(at.height));
    svg.innerHTML =
      '<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto">' +
      '<path d="M0 0L10 5L0 10z"/></marker></defs>';
    for (const d of at.lines) svg.append(svgPath(d));
  };
  place(shape);

  const bracket = h('div', { class: 'bracket tree-scroll' }, tree);

  // Packing again once the screen has moved: the cards glide to their new
  // places (a cheap transform), and are really moved there when they arrive.
  let landing: (() => void) | undefined;
  let timer = 0;
  drawn.set(bracket, {
    from: () => from,
    update(next, nextOptions) {
      const nextViews = resolve(next.bracket);
      if (structure(nextViews) !== structure(views)) return false;
      views = nextViews;
      options = { ...nextOptions, numbers: new Map(next.bracket.matches.map((m) => [m.id, m.number])) };
      for (const [id, card] of cards) {
        const fresh = matchCard(views.get(id)!, options);
        // Where it's drawn (and any glide under way) carries over.
        const style = card.getAttribute('style');
        if (style !== null) fresh.setAttribute('style', style);
        if (fresh.isEqualNode(card)) continue;
        card.replaceWith(fresh);
        cards.set(id, fresh);
      }
      return true;
    },
    pack(next, done) {
      landing?.();
      const target = layout(views, next);
      from = next;
      const moved = [...target.cards].some(([id, spot]) => spot.y !== shape.cards.get(id)!.y);
      if (!moved && target.height === shape.height) return;
      // The match nearest the middle of the screen stays where it is.
      const hold = nearestMiddle(bracket, cards, target);
      const shift = hold ? shape.cards.get(hold)!.y - target.cards.get(hold)!.y : 0;
      tree.classList.add('packing');
      for (const [id, spot] of target.cards) {
        cards.get(id)!.style.transform = `translateY(${spot.y + shift - shape.cards.get(id)!.y}px)`;
      }
      const before = new Map(shape.labels.map((l) => [l.key, l.y]));
      for (const label of target.labels) {
        labels.get(label.key)!.style.transform = `translateY(${label.y + shift - before.get(label.key)!}px)`;
      }
      landing = () => {
        landing = undefined;
        clearTimeout(timer);
        tree.classList.remove('packing');
        place(target);
        shape = target;
        // Put back the shift by scrolling the page, so nothing seems to move.
        if (bracket.isConnected) done(shift);
      };
      timer = window.setTimeout(() => landing?.(), GLIDE);
    },
  });
  return bracket;
}

/** Packs a bracket drawn by bracketView for the screen's left edge at `from` (at full size). */
export function packBracket(bracket: HTMLElement, from: number, done: (shift: number) => void): void {
  drawn.get(bracket)?.pack(from, done);
}

/** Where a bracket is packed from now. */
export function bracketFrom(bracket: HTMLElement): number {
  return drawn.get(bracket)?.from() ?? 0;
}

/**
 * Shows new results in a bracket drawn by bracketView, like Bracketry's
 * applyMatchesUpdates: only the matches that changed are redrawn, where they
 * are, so the page, the zoom and the scroll all stay put. Gives false, having
 * changed nothing, when the bracket's shape changed (a late player, say) and it
 * has to be drawn again.
 */
export function updateBracket(bracket: HTMLElement, tournament: BracketTournament, options: BracketViewOptions): boolean {
  return drawn.get(bracket)?.update(tournament, options) ?? false;
}

const drawn = new WeakMap<
  HTMLElement,
  {
    from: () => number;
    pack: (from: number, done: (shift: number) => void) => void;
    update: (tournament: BracketTournament, options: BracketViewOptions) => boolean;
  }
>();

/** What the layout depends on: which matches are shown, where, and what feeds them. */
function structure(views: Views): string {
  return JSON.stringify(
    [...views.values()]
      .filter(isShown)
      .map(({ match }) => [match.id, match.side, match.round, match.number, match.slots.map((s) => ('winnerOf' in s ? `w${s.winnerOf}` : 'loserOf' in s ? `l${s.loserOf}` : ''))]),
  );
}

/** The match on the screen nearest its middle, among those still drawn where they'll be. */
function nearestMiddle(bracket: HTMLElement, cards: Map<MatchId, HTMLElement>, target: Shape): MatchId | undefined {
  const box = bracket.getBoundingClientRect();
  const middle = window.innerHeight / 2;
  let best: { id: MatchId; distance: number } | undefined;
  for (const [id, card] of cards) {
    if (!target.cards.has(id)) continue;
    const at = card.getBoundingClientRect();
    if (at.right <= box.left || at.left >= box.right) continue;
    const distance = Math.abs((at.top + at.bottom) / 2 - middle);
    if (!best || distance < best.distance) best = { id, distance };
  }
  return best?.id;
}

// Card and gap sizes in pixels; the CSS for .tree uses the same numbers.
const CARD_WIDTH = 240;
const COLUMN_GAP = 48;
const HEAD = 30;
const SLOT = 52;
const CARD_HEIGHT = HEAD + 2 * SLOT;
const ROW = CARD_HEIGHT + 20;
const SIDE_TITLE = 42;
const TITLES = 32;
const SIDE_GAP = 40;
const FINAL_GAP = 80;
/** How long cards take to glide to their packed places, in milliseconds; matches the CSS. */
const GLIDE = 220;

interface Point {
  x: number;
  y: number;
}

interface Label extends Point {
  key: string;
  tag: 'h2' | 'h3';
  class: string;
  text: string;
  width?: number;
}

/** Where everything goes, for one place the screen's left edge can be. */
interface Shape {
  cards: Map<MatchId, Point>;
  labels: Label[];
  lines: string[];
  /** Each round's left edge, for scrolling to stop at. */
  columns: number[];
  width: number;
  height: number;
}

interface Block {
  x: number;
  y: number;
  width: number;
  height: number;
  placed: { view: MatchView; x: number; y: number }[];
  labels: Label[];
  lines: string[];
  columns: number[];
}

function layout(views: Views, from: number): Shape {
  const winners = sideBlock(views, 'W', 'Winners bracket', 0, 0, from);
  const losers = sideBlock(views, 'L', 'Losers bracket', 0, winners ? winners.height + SIDE_GAP : 0, from);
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
  const final = sideBlock(views, 'F', 'Final', leftWidth + FINAL_GAP, finalTop, 0);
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

  return {
    cards: new Map(blocks.flatMap((b) => b.placed.map((p) => [p.view.match.id, { x: p.x, y: p.y }] as const))),
    labels: blocks.flatMap((b) => b.labels),
    lines,
    columns: [...new Set(blocks.flatMap((b) => b.columns))].sort((a, b) => a - b),
    width: Math.max(...blocks.map((b) => b.x + b.width)),
    height: Math.max(...blocks.map((b) => b.y + b.height)),
  };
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

/**
 * Lays out one bracket as a tree, with its top-left corner at (x, y). Rounds
 * wholly left of `from` are out of sight: the rest pack together, and only
 * they count towards its height.
 */
function sideBlock(views: Views, which: Side, title: string, x: number, y: number, from: number): Block | null {
  const shown = [...views.values()].filter((v) => v.match.side === which && isShown(v));
  if (shown.length === 0) return null;
  const last = Math.max(...[...views.values()].filter((v) => v.match.side === which).map((v) => v.match.round));
  const left = (column: number) => x + column * (CARD_WIDTH + COLUMN_GAP);
  const top = (row: number) => y + SIDE_TITLE + TITLES + row * ROW;
  const rounds = [...new Set(shown.map((v) => v.match.round))].sort((a, b) => a - b);
  const columns = rounds.length;
  let first = 0;
  while (first < columns - 1 && left(first) + CARD_WIDTH <= from) first++;
  const spots = packFrom(
    shown.map((v) => v.match),
    first,
  );
  const rows = Math.max(...[...spots.values()].filter((s) => s.column >= first).map((s) => s.row)) + 1;

  const labels: Label[] = [
    { key: which, tag: 'h2', class: 'side-title', text: title, x, y },
    ...rounds.map((round, column) => ({
      key: `${which}${round}`,
      tag: 'h3' as const,
      class: 'round-title',
      text: roundName(which, round, last),
      x: left(column),
      y: y + SIDE_TITLE,
      width: CARD_WIDTH,
    })),
  ];

  const placed = shown.map((view) => {
    const spot = spots.get(view.match.id)!;
    return { view, x: left(spot.column), y: top(spot.row), column: spot.column };
  });

  // An arrow from each match to the spot its winner goes to in the next match,
  // except from rounds out of sight.
  const lines: string[] = [];
  for (const to of placed) {
    to.view.match.slots.forEach((source, i) => {
      const from = 'winnerOf' in source ? placed.find((p) => p.view.match.id === source.winnerOf) : undefined;
      if (from && from.column >= first) {
        lines.push(elbow(from.x + CARD_WIDTH, from.y + HEAD + SLOT, to.x - 2, to.y + HEAD + SLOT * (i + 0.5)));
      }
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
    columns: rounds.map((_, column) => left(column)),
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
