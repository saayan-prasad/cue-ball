import type { PageFactory } from '../app';
import { h } from '../ui/dom';

export const notFoundPage: PageFactory = () => ({
  el: h(
    'section',
    null,
    h('h1', null, 'Page not found'),
    h('p', null, h('a', { href: '#/' }, 'Back to the tournaments')),
  ),
});
