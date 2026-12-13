import { h } from './dom';

/** How far a bracket can be zoomed in. */
const MOST = 2;
/** The least it shrinks to, even for a huge bracket. */
const LEAST = 0.25;
/** The smallest a bracket opens at: about three rounds across a phone, with names still readable. */
const READABLE = 0.5;
/** How much each − or + press changes it. */
const STEP = 1.25;

/**
 * 1 is full size; 'fit' shows the whole bracket, however small; 'open' is how
 * a bracket starts: as much of it as fits while names can still be read.
 */
export type Zoom = number | 'fit' | 'open';

/** The zoom a bracket opens at, given the one that would show all of it. */
export function openingZoom(fitting: number): number {
  return Math.min(1, Math.max(READABLE, fitting));
}

/**
 * Zooming a bracket: pinching it with two fingers (or Ctrl + scroll on a
 * computer), − and + buttons, and Fit, which shows all of it at once. The
 * bracket is scaled with a transform, in a box of the scaled size so that
 * scrolling works. Not with CSS zoom: iPhones then draw bold names, the
 * winners, at full size, and they get cut off.
 *
 * Gives the controls to put above the bracket and `fit`, which the page calls
 * right after drawing, so the bracket never flashes at the wrong size.
 * `zoom` is where it starts; `onChange` hears each change, so the page can keep it as results come in.
 */
export function bracketZoom(
  bracket: HTMLElement,
  zoom: Zoom,
  onChange: (zoom: Zoom) => void,
): { controls: HTMLElement; fit: () => void } {
  const tree = () => bracket.querySelector<HTMLElement>('.tree');
  // The box that takes up the scaled bracket's room on the page.
  const sheet = h('div', { class: 'tree-sheet' });
  const drawn = tree();
  if (drawn) {
    drawn.replaceWith(sheet);
    sheet.append(drawn);
  }
  const shown = h('span', { class: 'zoom-level muted small' });
  const button = (label: string, title: string, onclick: () => void) =>
    h('button', { type: 'button', class: 'zoom-button', title, 'aria-label': title, onclick }, label);
  const controls = h(
    'div',
    { class: 'zoom-controls' },
    // Nothing else says a bracket can be pinched; only shown on touch screens.
    h('span', { class: 'pinch-hint muted small' }, 'Pinch to zoom'),
    button('−', 'Zoom out', () => set(current() / STEP)),
    shown,
    button('+', 'Zoom in', () => set(current() * STEP)),
    button('Fit', 'Show the whole bracket', () => set('fit')),
  );

  /** The zoom that shows the whole width. */
  const fitting = () => {
    const t = tree();
    if (!t) return 1;
    return clamp((bracket.clientWidth - 8) / t.offsetWidth);
  };
  const current = () => (zoom === 'fit' ? fitting() : zoom === 'open' ? openingZoom(fitting()) : zoom);

  const apply = () => {
    const t = tree();
    if (!t) return;
    const z = current();
    // offsetWidth and offsetHeight are its full size, whatever it's scaled to.
    t.style.transform = `scale(${z})`;
    sheet.style.width = `${t.offsetWidth * z}px`;
    sheet.style.height = `${t.offsetHeight * z}px`;
    shown.textContent = `${Math.round(z * 100)}%`;
  };

  function set(next: number | 'fit', keep?: { x: number; y: number }) {
    const t = tree();
    if (!t) return;
    const before = current();
    zoom = next === 'fit' ? 'fit' : clamp(next);
    const after = current();
    // Keep the point at `keep` (on the screen) where it is.
    if (keep && after !== before) {
      const box = bracket.getBoundingClientRect();
      const top = t.getBoundingClientRect().top;
      const x = (bracket.scrollLeft + keep.x - box.left) / before;
      const y = (keep.y - top) / before;
      apply();
      bracket.scrollLeft = x * after - (keep.x - box.left);
      window.scrollBy(0, top + y * after - keep.y);
    } else apply();
    onChange(zoom);
  }

  // Pinching: two fingers on the bracket. One finger still scrolls as usual.
  // Touch events, not pointer events: on iPhones, Safari takes two moving
  // fingers for a scroll and cancels their pointer events, so a pinch never got
  // going. Cancelling the touches themselves keeps Safari out of it.
  let pinch: { distance: number; zoom: number } | undefined;
  const points = (e: TouchEvent) => [...e.touches].map((t) => ({ x: t.clientX, y: t.clientY }));
  bracket.addEventListener(
    'touchstart',
    (e) => {
      if (e.touches.length !== 2) return;
      e.preventDefault();
      pinch = { distance: fingerSpread(points(e)).distance, zoom: current() };
    },
    { passive: false },
  );
  bracket.addEventListener(
    'touchmove',
    (e) => {
      if (!pinch || e.touches.length !== 2) return;
      if (e.cancelable) e.preventDefault();
      const { distance, middle } = fingerSpread(points(e));
      if (pinch.distance > 0) set(pinch.zoom * (distance / pinch.distance), middle);
    },
    { passive: false },
  );
  const lift = (e: TouchEvent) => {
    if (e.touches.length < 2) pinch = undefined;
  };
  bracket.addEventListener('touchend', lift);
  bracket.addEventListener('touchcancel', lift);
  // Safari's own pinch events: stop them zooming the whole page instead.
  for (const type of ['gesturestart', 'gesturechange']) {
    bracket.addEventListener(type, (e) => e.preventDefault(), { passive: false });
  }
  // A trackpad pinch, or Ctrl + scroll, on a computer.
  bracket.addEventListener(
    'wheel',
    (e) => {
      if (!e.ctrlKey) return;
      e.preventDefault();
      set(current() * Math.exp(-e.deltaY / 200), { x: e.clientX, y: e.clientY });
    },
    { passive: false },
  );

  const fit = () => {
    if (!tree()) return;
    // Not on the page yet (its very first drawing): once it is.
    if (!bracket.isConnected) return void requestAnimationFrame(() => bracket.isConnected && apply());
    apply();
  };
  return { controls, fit };
}

/** How far apart two fingers are, and the point halfway between them. */
export function fingerSpread([a, b]: { x: number; y: number }[]): { distance: number; middle: { x: number; y: number } } {
  return { distance: Math.hypot(a.x - b.x, a.y - b.y), middle: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } };
}

function clamp(zoom: number): number {
  return Math.min(MOST, Math.max(LEAST, zoom));
}
