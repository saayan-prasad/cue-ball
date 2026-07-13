import { pubHref } from '../paths';
import QRCode from 'qrcode';
import { h } from './dom';

/** The address of a tournament, for sharing. */
export function shareLink(pub: string, tournamentId: string): string {
  return `${location.origin}${location.pathname}${pubHref(pub, `t/${tournamentId}`)}`;
}

/** A QR code for some text, as an element holding an SVG. */
export function qrCode(text: string, className = 'qr'): HTMLElement {
  const holder = h('div', { class: className, 'aria-label': `QR code for ${text}`, role: 'img' });
  QRCode.toString(text, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' })
    .then((svg) => (holder.innerHTML = svg))
    .catch(() => (holder.textContent = ''));
  return holder;
}
