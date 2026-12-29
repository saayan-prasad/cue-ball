import { h } from './dom';

/** How far a bracket can be zoomed in. */
const MOST = 2;
/** The least − and pinching shrink it to, unless Fit needs it smaller still. */
const LEAST = 0.25;
/** Fit never goes below this, so a bracket can't shrink to nothing. */
const TINIEST = 0.02;
/** How much each − or + press changes it. */
const STEP = 1.25;
/** How long − and + take to glide to the new zoom, in milliseconds. */
const GLIDE = 200;

/** Snapping one round at a time stops below this, where several rounds fit across. */
const SNAPS_FROM = 0.75;

/** 1 is full size, which brackets open at; 'fit' shows the whole bracket, however small. */
export type Zoom = number | 'fit';

/**
 * Zooming a bracket: pinching it with two fingers (or Ctrl + scroll on a
 * computer), − and + buttons, and Fit, which shows all of it at once. The
 * bracket is scaled with a transform, in a box of the scaled size so that
 * scrolling works. Not with CSS zoom: iPhones then draw bold names, the
 * winners, at full size, and they get cut off.
 *
 * Gives the controls to put above the bracket and `fit`, which the page calls
 * right after drawing, so the bracket never flashes at the wrong size; `scale`,
 * the zoom now, and `busy`, true while a zoom is in progress.
 * `zoom` is where it starts; `onChange` hears each change, so the page can keep it as results come in.
 */
export function bracketZoom(
  bracket: HTMLElement,
  zoom: Zoom,
  onChange: (zoom: Zoom) => void,
): { controls: HTMLElement; fit: () => void; scale: () => number; busy: () => boolean } {
  const tree = () => bracket.querySelector<HTMLElement>('.tree');
  // The box that takes up the scaled bracket's room on the page.
  const sheet = h('div', { class: 'tree-sheet' });
  const drawn = tree();
  if (drawn) {
    drawn.replaceWith(sheet);
    sheet.append(drawn);
    // Its room is taken from the start, before anything is measured: a sheet
    // with no height would make the page briefly shorter, and the browser
    // would pull the page up. For 'fit' it's a guess, put right on fitting.
    const { width, height } = fullSize(drawn);
    const z = zoom === 'fit' ? 1 : zoom;
    sheet.style.width = `${width * z}px`;
    sheet.style.height = `${height * z}px`;
  }
  const shown = h('span', { class: 'zoom-level muted small' });
  const button = (label: string, title: string, onclick: () => void) =>
    h('button', { type: 'button', class: 'zoom-button', title, 'aria-label': title, onclick }, label);
  const controls = h(
    'div',
    { class: 'zoom-controls' },
    // Nothing else says a bracket can be pinched; only shown on touch screens.
    h('span', { class: 'pinch-hint muted small' }, 'Pinch to zoom'),
    button('−', 'Zoom out', () => zoomBy(1 / STEP)),
    shown,
    button('+', 'Zoom in', () => zoomBy(STEP)),
    button('Fit', 'Show the whole bracket', () => {
      finish();
      set('fit');
      // From the left edge, wherever it was scrolled to.
      bracket.scrollLeft = 0;
    }),
  );

  /**
   * The zoom that shows the whole width, however small that is (like a map's
   * or a drawing app's "zoom to fit"): a big bracket on a phone needs less than
   * a quarter of full size.
   */
  const fitting = () => {
    const t = tree();
    if (!t) return 1;
    return fitZoom(bracket.clientWidth - 8, fullSize(t).width);
  };
  const clamp = (z: number) => clampZoom(z, fitting());
  const current = () => (zoom === 'fit' ? fitting() : zoom);

  const apply = () => {
    const t = tree();
    if (!t) return;
    const z = current();
    const { width, height } = fullSize(t);
    t.style.transform = `scale(${z})`;
    sheet.style.width = `${width * z}px`;
    sheet.style.height = `${height * z}px`;
    shown.textContent = percent(z);
    // Big enough that a round is about a screen wide: scrolling stops at each one.
    bracket.classList.toggle('snap-rounds', z >= SNAPS_FROM);
  };

  function set(next: number | 'fit') {
    if (!tree()) return;
    zoom = next === 'fit' ? 'fit' : clamp(next);
    apply();
    onChange(zoom);
  }

  // A zoom in progress (a pinch, a press of − or +, or Ctrl + scroll). Like
  // map and chart zooms, it only stretches and moves a picture of the bracket,
  // at most once a screen refresh, which phones do without redrawing anything.
  // The real change, and a sharp redraw, happen once, when it ends.
  let live: Stretch | undefined;
  let frame = 0;
  let wheelStops = 0;
  // Where − and + are heading, so pressing twice quickly zooms twice.
  let aiming: number | undefined;

  /** Starts one, holding still the point of the bracket at `at` on the screen. */
  const begin = (at: Point): Stretch | undefined => {
    const t = tree();
    if (!t) return undefined;
    finish();
    const box = sheet.getBoundingClientRect();
    t.style.willChange = 'transform';
    bracket.classList.add('zooming');
    live = { from: current(), sheet: { x: box.left, y: box.top }, held: { x: at.x - box.left, y: at.y - box.top }, by: 1, to: at };
    return live;
  };
  const draw = () => {
    frame = 0;
    const t = tree();
    if (!live || !t) return;
    const { x, y, zoom: z } = stretched(live);
    t.style.transform = `translate(${x}px, ${y}px) scale(${z})`;
    shown.textContent = percent(z);
  };
  /** Zooms the one in progress to `by` times where it started, with the held point at `to`. */
  const stretch = (by: number, to: Point) => {
    if (!live) return;
    live.by = clamp(live.from * by) / live.from;
    live.to = to;
    if (!frame) frame = requestAnimationFrame(draw);
  };
  /** Ends the one in progress: the bracket really is that size now, and scrolled so nothing moves. */
  function finish() {
    const done = live;
    if (!done) return;
    live = undefined;
    aiming = undefined;
    cancelAnimationFrame(frame);
    frame = 0;
    clearTimeout(wheelStops);
    const { x, y, zoom: z } = stretched(done);
    zoom = z;
    apply();
    bracket.classList.remove('zooming');
    bracket.scrollLeft -= x;
    window.scrollBy(0, -y);
    onChange(zoom);
    // Drawn sharp again at its new size, now it's still.
    requestAnimationFrame(() => {
      const t = tree();
      if (t && !live) t.style.willChange = '';
    });
  }

  /**
   * − and +: a short glide, about the middle of what's on the screen. While
   * the top of the bracket is on the screen, it zooms from there, so nothing
   * above it moves, the buttons included: a second quick press lands on the
   * same button.
   */
  const zoomBy = (factor: number) => {
    const target = clamp((aiming ?? current()) * factor);
    const box = bracket.getBoundingClientRect();
    const top = sheet.getBoundingClientRect().top;
    const middle = {
      x: box.left + bracket.clientWidth / 2,
      y: top >= controls.getBoundingClientRect().bottom ? top : (Math.max(box.top, 0) + Math.min(box.bottom, window.innerHeight)) / 2,
    };
    const glide = begin(middle);
    if (!glide) return;
    aiming = target;
    const by = target / glide.from;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stretch(by, middle);
      return finish();
    }
    const started = performance.now();
    const step = (now: number) => {
      if (live !== glide) return;
      const progress = Math.min(1, (now - started) / GLIDE);
      const eased = 1 - (1 - progress) ** 3;
      // Evenly in proportion, so zooming in and out feel the same.
      glide.by = Math.exp(Math.log(by) * eased);
      draw();
      if (progress < 1) frame = requestAnimationFrame(step);
      else finish();
    };
    frame = requestAnimationFrame(step);
  };

  // Pinching: two fingers on the bracket. One finger still scrolls as usual.
  // Touch events, not pointer events: on iPhones, Safari takes two moving
  // fingers for a scroll and cancels their pointer events, so a pinch never got
  // going. Cancelling the touches themselves keeps Safari out of it.
  // The bracket follows the fingers: it zooms as they spread and moves as they move.
  let pinchStart = 0;
  const points = (e: TouchEvent) => [...e.touches].map((t) => ({ x: t.clientX, y: t.clientY }));
  bracket.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      const { distance, middle } = fingerSpread(points(e));
      if (begin(middle)) pinchStart = distance;
    },
    { passive: false },
  );
  bracket.addEventListener(
    'touchmove',
    (e) => {
      if (!live || !pinchStart || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const { distance, middle } = fingerSpread(points(e));
      stretch(distance / pinchStart, middle);
    },
    { passive: false },
  );
  const lift = (e: TouchEvent) => {
    if (!pinchStart || e.touches.length >= 2) return;
    pinchStart = 0;
    finish();
  };
  bracket.addEventListener('touchend', lift);
  bracket.addEventListener('touchcancel', lift);
  // Safari's own pinch events: stop them zooming the whole page instead.
  for (const type of ['gesturestart', 'gesturechange']) {
    bracket.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }

  // A trackpad pinch, or Ctrl + scroll, on a computer: it ends a moment after the last one.
  bracket.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      if (!live || pinchStart || aiming !== undefined) begin({ x: e.clientX, y: e.clientY });
      if (!live) return;
      stretch(live.by * Math.exp(-e.deltaY / 200), live.to);
      clearTimeout(wheelStops);
      wheelStops = window.setTimeout(finish, 150);
    },
    { passive: false },
  );

  const fit = () => {
    if (!tree() || live) return;
    // Not on the page yet (its very first drawing): once it is.
    if (!bracket.isConnected) return void requestAnimationFrame(() => bracket.isConnected && apply());
    apply();
  };
  return { controls, fit, scale: current, busy: () => live !== undefined };
}

interface Point {
  x: number;
  y: number;
}

/** A zoom in progress, from where it started. */
export interface Stretch {
  /** The zoom it started at. */
  from: number;
  /** Where the bracket's top left corner was on the screen. */
  sheet: Point;
  /** The point held still, from that corner, as it was drawn then. */
  held: Point;
  /** How many times bigger than at the start it is now. */
  by: number;
  /** Where on the screen the held point is now. */
  to: Point;
}

/**
 * How to draw a zoom in progress: moved by `x` and `y` from where it was, at
 * `zoom`, so that the held point is at `to`.
 */
export function stretched(s: Stretch): { x: number; y: number; zoom: number } {
  return {
    x: s.to.x - s.sheet.x - s.held.x * s.by,
    y: s.to.y - s.sheet.y - s.held.y * s.by,
    zoom: s.from * s.by,
  };
}

/** How far apart two fingers are, and the point halfway between them. */
export function fingerSpread([a, b]: Point[]): { distance: number; middle: Point } {
  return { distance: Math.hypot(a.x - b.x, a.y - b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}

/** The zoom at which a bracket `width` wide fills `room`, however small, but never above full size twice over. */
export function fitZoom(room: number, width: number): number {
  return Math.min(MOST, Math.max(TINIEST, room / width));
}

/** A zoom kept in bounds: − and pinching stop at a quarter, or at the fit zoom `fit` if that's smaller. */
export function clampZoom(zoom: number, fit: number): number {
  return Math.min(MOST, Math.max(Math.min(LEAST, fit), zoom));
}

function percent(zoom: number): string {
  return `${Math.round(zoom * 100)}%`;
}

/**
 * The bracket's size before it's scaled, from the size its layout gave it, so
 * finding it doesn't make the browser lay out the page.
 */
function fullSize(tree: HTMLElement): { width: number; height: number } {
  return {
    width: parseFloat(tree.style.width) || tree.offsetWidth,
    height: parseFloat(tree.style.height) || tree.offsetHeight,
  };
}
