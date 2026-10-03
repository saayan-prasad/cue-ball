/**
 * A pretend tap on something on the page: a ring that pulses over it for a
 * moment, as if a finger pressed it. Used by the tutorial for running a
 * league to show choosing a winner. To take it out, set SHOW_TAP to false
 * (or delete this file and the one call to showTap in run.ts).
 */
export const SHOW_TAP = true;

const LASTS = 900; // milliseconds, matching tour-tap in style.css

export async function showTap(el: Element): Promise<void> {
  if (!SHOW_TAP) return;
  const box = el.getBoundingClientRect();
  const ring = document.createElement('div');
  ring.className = 'tour-tap';
  ring.setAttribute('aria-hidden', 'true');
  ring.style.left = `${box.left + Math.min(box.width / 2, 40)}px`;
  ring.style.top = `${box.top + box.height / 2}px`;
  document.body.append(ring);
  await new Promise((resolve) => setTimeout(resolve, LASTS));
  ring.remove();
}
