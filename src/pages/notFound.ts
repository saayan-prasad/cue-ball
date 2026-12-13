import type { TopPageFactory } from '../app';
import { h } from '../ui/dom';

export const notFoundPage: TopPageFactory = () => ({
  el: h(
    'section',
    null,
    h('h1', null, 'Page not found'),
    h('p', null, h('a', { class: 'button link', href: '#/' }, 'Back to the start')),
  ),
});
