import type { PageFactory } from '../app';
import { champion, resolve } from '../bracket/resolve';
import type { Player } from '../players';
import { everyone, type Tournament } from '../tournament';
import { h, replaceChildren } from '../ui/dom';

export const homePage: PageFactory = ({ store }) => {
  const list = h('div');
  let tournaments: Tournament[] = [];
  let players: Player[] = [];

  const item = (t: Tournament) => {
    const winner = champion(resolve(t.bracket));
    const winnerName = winner && players.find((p) => p.id === winner)?.name;
    const date = new Date(t.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    return h(
      'li',
      null,
      h(
        'a',
        { class: 'card tournament-link', href: `#/t/${t.id}` },
        h('strong', null, t.name),
        h('span', { class: 'muted' }, `${date} · ${everyone(t).length} players`),
        h('span', { class: 'spacer' }),
        winnerName ? h('span', null, `🏆 ${winnerName}`) : null,
        t.locked ? h('span', { class: 'muted', title: 'Locked' }, '🔒') : null,
      ),
    );
  };

  const render = () => {
    const newest = [...tournaments].sort((a, b) => b.createdAt - a.createdAt);
    const current = newest.filter((t) => !t.locked);
    const past = newest.filter((t) => t.locked);
    replaceChildren(
      list,
      newest.length === 0 && h('p', { class: 'muted' }, 'No tournaments yet.'),
      current.length > 0 && [h('h2', null, 'In progress'), h('ul', { class: 'tournament-list' }, current.map(item))],
      past.length > 0 && [h('h2', null, 'Finished'), h('ul', { class: 'tournament-list' }, past.map(item))],
    );
  };

  const stops = [
    store.watchTournaments((latest) => ((tournaments = latest), render())),
    store.watchPlayers((latest) => ((players = latest), render())),
  ];
  return {
    el: h(
      'section',
      null,
      h(
        'div',
        { class: 'row' },
        h('h1', null, 'Tournaments'),
        h('span', { class: 'spacer' }),
        h('a', { class: 'button primary', href: '#/new' }, 'New tournament'),
      ),
      list,
    ),
    dispose: () => stops.forEach((stop) => stop()),
  };
};
