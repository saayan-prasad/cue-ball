import type { PageFactory } from '../app';
import { everyone, type Tournament } from '../tournament';
import { h, replaceChildren } from '../ui/dom';

export const homePage: PageFactory = ({ store }) => {
  const list = h('div');
  const render = (tournaments: Tournament[]) => {
    const newest = [...tournaments].sort((a, b) => b.createdAt - a.createdAt);
    replaceChildren(
      list,
      newest.length
        ? h(
            'ul',
            { class: 'tournament-list' },
            newest.map((t) =>
              h(
                'li',
                null,
                h(
                  'a',
                  { class: 'card tournament-link', href: `#/t/${t.id}` },
                  h('strong', null, t.name),
                  h('span', { class: 'muted' }, `${everyone(t).length} players`),
                ),
              ),
            ),
          )
        : h('p', { class: 'muted' }, 'No tournaments yet.'),
    );
  };
  const stop = store.watchTournaments(render);
  return {
    el: h(
      'section',
      null,
      h('div', { class: 'row' }, h('h1', null, 'Tournaments'), h('span', { class: 'spacer' }), h('a', { class: 'button primary', href: '#/new' }, 'New tournament')),
      list,
    ),
    dispose: stop,
  };
};
