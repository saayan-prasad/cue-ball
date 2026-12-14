export type Child = Node | string | number | null | undefined | false | Child[];
type Props = Record<string, unknown>;

/**
 * Builds an element: h('button', { class: 'primary', onclick: go }, 'Start').
 * Props starting with "on" become event listeners; false and null are skipped.
 */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props?: Props | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props ?? {})) {
    if (value === false || value === null || value === undefined) continue;
    if (key.startsWith('on') && typeof value === 'function') {
      el.addEventListener(key.slice(2), value as EventListener);
    } else if (key === 'class') {
      el.className = String(value);
    } else if (key === 'value' || key === 'checked') {
      (el as unknown as Record<string, unknown>)[key] = value;
    } else {
      el.setAttribute(key, value === true ? '' : String(value));
    }
  }
  append(el, children);
  return el;
}

export function append(parent: Node, children: Child[]): void {
  for (const child of children) {
    if (child === null || child === undefined || child === false) continue;
    if (Array.isArray(child)) append(parent, child);
    else parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
  }
}

/**
 * Like replaceChildren, but only what changed is swapped. An element passed
 * again stays where it is, so it keeps its scroll and anything opened in it;
 * one that looks exactly like what's already there leaves that alone.
 */
export function patchChildren(el: Element, ...children: Child[]): void {
  const next: Node[] = [];
  const collect = (list: Child[]) => {
    for (const child of list) {
      if (child === null || child === undefined || child === false) continue;
      if (Array.isArray(child)) collect(child);
      else next.push(child instanceof Node ? child : document.createTextNode(String(child)));
    }
  };
  collect(children);
  const wanted = new Set(next);
  let at = el.firstChild;
  const drop = () => {
    const gone = at!;
    at = gone.nextSibling;
    gone.remove();
  };
  for (const node of next) {
    if (node === at) {
      at = at.nextSibling;
    } else if (node.parentNode === el && at && at.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) {
      // Kept, further on: what was between is gone.
      while (at !== node) drop();
      at = node.nextSibling;
    } else if (at && !wanted.has(at) && node.parentNode !== el && at.isEqualNode(node)) {
      at = at.nextSibling;
    } else {
      el.insertBefore(node, at);
    }
  }
  while (at) drop();
}

/** Replaces everything inside an element. */
export function replaceChildren(el: Element, ...children: Child[]): void {
  el.replaceChildren();
  append(el, children);
}
