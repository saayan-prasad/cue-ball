import { h, replaceChildren } from '../ui/dom';

/** One step of a tutorial. */
export interface Step {
  /** The page to show first, as an address such as "#/g/example". */
  go?: string | (() => string);
  /** What to point at: a CSS selector, or a function that finds it. */
  target?: string | (() => Element | null | undefined);
  text: string;
  /**
   * For steps where the person does something themselves: true once it's
   * done. The tutorial moves on by itself when it is.
   */
  done?: () => boolean | Promise<boolean>;
  /** Does the step for them, for anyone who'd rather watch. */
  doIt?: () => Promise<void>;
  /** Runs when the step begins, for example to note how things were. */
  start?: () => void | Promise<void>;
}

/** How often the tutorial looks for its target and checks whether a step is done. */
const LOOK_EVERY = 150;
/** How long "Do it for me" stays off after doing a step that hasn't moved on. */
const AGAIN_AFTER = 3000;
/** How long "Done!" shows before the next step. */
const DONE_FOR = 600;

let stopCurrent: (() => void) | undefined;
/** Where a tutorial leaves people when it's finished or skipped: the code page. */
const HOME = '#/choose';

export function tourRunning(): boolean {
  return stopCurrent !== undefined;
}

export function stopTour(): void {
  stopCurrent?.();
}

/**
 * Walks through `steps` with a card at the bottom of the screen, dimming the
 * page around each step's target. It can be skipped at any point.
 *
 * It keeps movement to a minimum: the card never moves, the page scrolls at
 * most once a step (only when the target is out of sight), and the spotlight
 * follows the target without animating, staying put while a page redraws.
 */
export function runTour(title: string, steps: Step[], onLeave?: () => void): void {
  stopTour();
  let index = -1;
  let timer: ReturnType<typeof setInterval> | undefined;
  let pointed: Element | null | undefined;
  let finished = false;
  let busy = false;

  const card = h('aside', { class: 'tour', role: 'dialog', 'aria-label': title });
  // A see-through box over the target whose huge shadow dims everything else.
  // It lets taps through, so the target can still be used.
  const spot = h('div', { class: 'tour-spot', 'aria-hidden': 'true' });
  document.body.append(spot, card);
  document.body.classList.add('tour-on');

  // The tutorial's pages shouldn't stay in the phone's Back history (Back after
  // it would lead into the example league). Each page visited during it is
  // marked with how many pages in it is, so leaving can step back over them all.
  const tourId = Math.random().toString(36).slice(2);
  const depthHere = (): number | undefined => {
    const mark = (history.state as { cueBallTour?: { id: string; depth: number } } | null)?.cueBallTour;
    return mark?.id === tourId ? mark.depth : undefined;
  };
  const markDepth = (depth: number) => history.replaceState({ ...(history.state ?? {}), cueBallTour: { id: tourId, depth } }, '');
  let depth = 0;
  markDepth(0);
  const onPageChange = () => {
    const known = depthHere();
    if (known === undefined) markDepth(++depth);
    else depth = known;
  };
  window.addEventListener('hashchange', onPageChange);

  /** Where the spotlight is: around the target, or nowhere (the whole page dimmed). */
  const place = () => {
    const el = pointed?.isConnected ? pointed : null;
    // While a page redraws, the old target is gone for a moment: leave the
    // spotlight where it is rather than moving it.
    if (!el) return;
    const box = el.getBoundingClientRect();
    const pad = 6;
    spot.classList.remove('tour-spot-none');
    Object.assign(spot.style, {
      left: `${box.left - pad}px`,
      top: `${box.top - pad}px`,
      width: `${box.width + 2 * pad}px`,
      height: `${box.height + 2 * pad}px`,
    });
  };
  const dimAll = () => spot.classList.add('tour-spot-none');
  let frame = 0;
  const placeSoon = () => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(place);
  };
  window.addEventListener('scroll', placeSoon, true);
  window.addEventListener('resize', placeSoon);

  // Some phone browsers draw their toolbar over the bottom of the page: keep
  // the card above whatever part of the screen is really visible.
  const viewport = window.visualViewport;
  const clearToolbar = () => {
    if (!viewport) return;
    const hidden = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
    card.style.setProperty('--tour-cover', `${Math.round(hidden)}px`);
  };
  viewport?.addEventListener('resize', clearToolbar);
  viewport?.addEventListener('scroll', clearToolbar);
  clearToolbar();

  /** Scrolls once, only if the target is hidden: off screen, or behind the card. */
  const bringIntoView = (el: Element) => {
    // Sideways first, in a bracket wider than the screen.
    const across = el.closest('.tree-scroll');
    if (across) {
      const outer = across.getBoundingClientRect();
      const inner = el.getBoundingClientRect();
      if (inner.left < outer.left || inner.right > outer.right) {
        across.scrollBy({ left: inner.left - outer.left - (outer.width - inner.width) / 2, behavior: 'smooth' });
      }
    }
    const box = el.getBoundingClientRect();
    // The top bar scrolls away with the page, so it only counts while it's on screen.
    const top = Math.max(0, document.querySelector('.topbar')?.getBoundingClientRect().bottom ?? 0) + 8;
    const bottom = card.getBoundingClientRect().top - 8;
    if (box.top >= top && box.bottom <= bottom) return;
    // Put it in the middle of the space above the card (its top, if it's tall).
    const room = bottom - top;
    const want = box.height < room ? top + (room - box.height) / 2 : top;
    window.scrollBy({ top: box.top - want, behavior: 'smooth' });
  };

  // Whether the current step's target has been found (and scrolled to) yet.
  let found = false;
  const point = (el: Element | null | undefined) => {
    if (el && el !== pointed) {
      pointed = el;
      // Only the first time in a step: later ones are the page redrawing.
      if (!found) bringIntoView(el);
      found = true;
    }
    placeSoon();
  };

  const find = (step: Step) =>
    typeof step.target === 'function' ? step.target() : step.target ? document.querySelector(step.target) : null;

  /**
   * Finished or skipped: tidy up (`onLeave`), step Back over the tutorial's
   * pages to where it started, then go to the code page.
   */
  const leave = () => {
    const back = depthHere() ?? 0;
    end();
    onLeave?.();
    const home = () => {
      if (location.hash !== HOME) location.hash = HOME;
    };
    if (back > 0) {
      window.addEventListener('popstate', home, { once: true });
      history.go(-back);
    } else home();
  };

  const end = () => {
    if (finished) return;
    finished = true;
    clearInterval(timer);
    cancelAnimationFrame(frame);
    window.removeEventListener('scroll', placeSoon, true);
    window.removeEventListener('resize', placeSoon);
    window.removeEventListener('hashchange', onPageChange);
    viewport?.removeEventListener('resize', clearToolbar);
    viewport?.removeEventListener('scroll', clearToolbar);
    spot.remove();
    card.remove();
    document.body.style.paddingBottom = '';
    document.body.classList.remove('tour-on');
    stopCurrent = undefined;
  };
  stopCurrent = end;

  const show = async (to: number) => {
    if (to >= steps.length) return leave();
    index = to;
    const step = steps[index];
    clearInterval(timer);
    // A new step: nothing highlighted until its target turns up.
    found = false;
    pointed = null;
    dimAll();
    if (step.go) {
      const where = typeof step.go === 'function' ? step.go() : step.go;
      if (location.hash !== where) location.hash = where;
    }
    await step.start?.();
    if (finished || index !== to) return;
    draw(step, false);
    // Pages redraw as things change, so keep finding the target, and keep
    // checking whether the person has done what the step asks.
    const look = async () => {
      if (finished || index !== to) return;
      point(find(step));
      if (step.done && !busy && (await step.done())) {
        clearInterval(timer);
        // Done by moving to another page (such as starting a tournament): the
        // next step's target is already on screen, so go straight to it.
        if (!pointed?.isConnected) return void show(to + 1);
        draw(step, true);
        setTimeout(() => index === to && void show(to + 1), DONE_FOR);
      }
    };
    timer = setInterval(() => void look(), LOOK_EVERY);
    void look();
  };

  const draw = (step: Step, didIt: boolean) => {
    const last = index === steps.length - 1;
    const shownAt = index;
    const waiting = step.done && !didIt;
    replaceChildren(
      card,
      h(
        'div',
        { class: 'tour-head' },
        h('span', { class: 'muted small' }, `${title} · ${index + 1} of ${steps.length}`),
        h('button', { class: 'link', onclick: leave }, last ? 'Close' : 'Skip tutorial'),
      ),
      h('p', null, step.text),
      didIt && h('p', { class: 'tour-done' }, last ? '✓ Done!' : '✓ Done!'),
      h(
        'div',
        { class: 'row tour-actions' },
        waiting && h('span', { class: 'muted small' }, 'Your turn, or…'),
        waiting &&
          step.doIt &&
          h(
            'button',
            {
              onclick: async (event: Event) => {
                const button = event.currentTarget as HTMLButtonElement;
                if (busy || button.disabled) return;
                const again = () => {
                  button.disabled = false;
                  button.textContent = 'Do it for me';
                };
                button.disabled = true;
                button.textContent = 'Doing it…';
                busy = true;
                try {
                  await step.doIt!();
                  // Done: the step moves on as soon as it notices. Until then
                  // the button stays off, so the second tap of a double tap
                  // can't do it twice (two shots, two results). Back on only
                  // if the step still hasn't moved on after a while.
                  setTimeout(() => index === shownAt && !finished && again(), AGAIN_AFTER);
                } catch (e) {
                  console.error(e);
                  again();
                } finally {
                  busy = false;
                }
              },
            },
            'Do it for me',
          ),
        !waiting && !didIt && h('button', { class: 'primary', onclick: () => void show(index + 1) }, last ? 'Finish' : 'Next'),
      ),
    );
    // Room below the page as tall as the card, so anything (even the buttons
    // at the very bottom) can scroll up above it. It's below everything, so
    // it doesn't move what's on screen.
    document.body.style.paddingBottom = `${card.offsetHeight + 32}px`;
  };

  void show(0);
}

/** The first button or link whose text starts with `label`. */
export function buttonLabelled(label: string, within: ParentNode = document): HTMLElement | undefined {
  return [...within.querySelectorAll<HTMLElement>('button, a')].find((el) => el.textContent?.trim().startsWith(label));
}
