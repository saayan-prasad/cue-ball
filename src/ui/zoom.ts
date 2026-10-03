import { h } from './dom';

/**
 * Shrinking a bracket to show all of it at once, for phones where it's wider
 * than the screen. Gives a button to put beside the bracket and `fit`, which
 * the page calls right after drawing (so the bracket never flashes full size).
 * `whole` says whether it starts shrunk; `onChange` hears when it's switched,
 * so the page can keep the choice when it redraws.
 */
export function bracketZoom(
  bracket: HTMLElement,
  whole: boolean,
  onChange: (whole: boolean) => void,
): { button: HTMLElement; fit: () => void } {
  const label = () => (whole ? 'Zoom in' : 'Whole bracket');
  // Invisible until measured, still taking its place so nothing moves.
  const button = h('button', { class: 'zoom-toggle', type: 'button', style: 'visibility: hidden' }, label());

  const fit = () => {
    const tree = bracket.querySelector<HTMLElement>('.tree');
    if (!tree) return;
    // Not on the page yet (its very first drawing): measure once it is.
    if (!bracket.isConnected) return void requestAnimationFrame(() => bracket.isConnected && fit());
    const room = bracket.clientWidth - 8;
    const wide = tree.offsetWidth > room;
    // Only offered when the bracket doesn't fit as it is; hidden without
    // taking it out, so nothing beside it moves.
    button.style.visibility = wide ? '' : 'hidden';
    const scale = whole && wide ? room / tree.offsetWidth : 1;
    tree.style.transform = scale < 1 ? `scale(${scale})` : '';
    bracket.style.height = scale < 1 ? `${Math.ceil(tree.offsetHeight * scale) + 12}px` : '';
    bracket.classList.toggle('zoomed-out', scale < 1);
    button.textContent = label();
  };

  button.addEventListener('click', () => {
    whole = !whole;
    onChange(whole);
    fit();
  });
  return { button, fit };
}
