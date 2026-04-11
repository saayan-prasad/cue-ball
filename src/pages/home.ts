import type { PageFactory } from '../app';
import { h } from '../ui/dom';

export const homePage: PageFactory = () => ({
  el: h('section', null, h('h1', null, 'Tournaments'), h('p', { class: 'muted' }, 'No tournaments yet.')),
});
