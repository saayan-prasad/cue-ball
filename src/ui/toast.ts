import { h } from './dom';

/** The message showing now, if any, and when it goes. */
let showing: { el: HTMLElement; timer: number } | undefined;

/**
 * Shows a short message at the bottom of the screen for a few seconds. Only
 * one at a time, like a phone's own snackbars: a new one, or the same one
 * again (say, after tapping twice), takes the place of the one showing.
 */
export function toast(message: string): void {
  if (showing) {
    clearTimeout(showing.timer);
    showing.el.remove();
  }
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  const timer = window.setTimeout(() => {
    el.remove();
    if (showing?.el === el) showing = undefined;
  }, 4000);
  showing = { el, timer };
}
