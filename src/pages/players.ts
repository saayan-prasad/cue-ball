import type { PageFactory } from '../app';
import { h } from '../ui/dom';

export const playersPage: PageFactory = () => ({
  el: h('section', null, h('h1', null, 'Players')),
});
