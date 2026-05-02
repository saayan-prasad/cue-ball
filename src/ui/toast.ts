import { h } from './dom';

/** Shows a short message at the bottom of the screen for a few seconds. */
export function toast(message: string): void {
  const el = h('div', { class: 'toast', role: 'status' }, message);
  document.body.append(el);
  setTimeout(() => el.remove(), 4000);
}
