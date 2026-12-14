import { leagueHref } from '../paths';
import type { PageFactory } from '../app';
import { resolve } from '../bracket/resolve';
import { ordinal, podium, standings } from '../bracket/standings';
import type { Player } from '../players';
import { isKiller, type BracketTournament } from '../tournament';
import { bracketView } from '../ui/bracketView';
import { qrCode, shareLink } from '../ui/share';
import { h, replaceChildren } from '../ui/dom';

/**
 * A read-only view for a TV or projector: the bracket scaled to fill the
 * screen, updating as results come in.
 */
export const displayPage: PageFactory = ({ store, league }, { id }) => {
  const el = h('section', { class: 'display' });
  let tournament: BracketTournament | undefined;
  let players: Player[] = [];

  const fit = () => {
    const tree = el.querySelector<HTMLElement>('.tree');
    const holder = el.querySelector<HTMLElement>('.display-bracket');
    if (!tree || !holder) return;
    const width = tree.offsetWidth;
    const height = tree.offsetHeight;
    const room = holder.getBoundingClientRect();
    const scale = Math.min(1.8, (window.innerWidth - 32) / width, (window.innerHeight - room.top - 16) / height);
    tree.style.transform = `scale(${scale})`;
    holder.style.height = `${height * scale}px`;
  };

  const render = () => {
    if (!tournament) {
      replaceChildren(el, h('h1', null, 'Tournament not found'));
      return;
    }
    const names = new Map(players.map((p) => [p.id, p.name]));
    const final = standings(resolve(tournament.bracket));
    replaceChildren(
      el,
      h(
        'header',
        { class: 'display-head' },
        h('h1', null, tournament.name),
        final && h('p', { class: 'champion' }, `🏆 ${final[0].players.map((p) => names.get(p)).join(', ')} won!`),
        h('span', { class: 'spacer' }),
        // Only worth scanning when other phones can see the same data.
        store.online && h('div', { class: 'display-qr' }, qrCode(shareLink(league.code, id)), h('span', null, 'Follow on your phone')),
        h('a', { class: 'display-close', href: leagueHref(league.code, `t/${id}`), title: 'Leave the big screen' }, '✕'),
      ),
      final &&
        h(
          'ol',
          { class: 'display-standings' },
          podium(final).slice(1).map((s) => h('li', null, `${ordinal(s.place)} ${s.players.map((p) => names.get(p)).join(', ')}`)),
        ),
      h('div', { class: 'display-bracket' }, bracketView(tournament, { names })),
    );
    requestAnimationFrame(fit);
  };

  window.addEventListener('resize', fit);
  const stops = [
    store.watchPlayers((latest) => ((players = latest), render())),
    store.watchTournament(id, (latest) => ((tournament = latest && !isKiller(latest) ? latest : undefined), render())),
  ];
  return {
    el,
    dispose: () => {
      window.removeEventListener('resize', fit);
      stops.forEach((stop) => stop());
    },
  };
};
