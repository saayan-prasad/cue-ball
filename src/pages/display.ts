import { leagueHref } from '../paths';
import type { PageFactory } from '../app';
import { resolve } from '../bracket/resolve';
import { ordinal, podium, standings } from '../bracket/standings';
import { playerNames, type Player } from '../players';
import { killerStandings, killerState } from '../killer';
import { isKiller, type Tournament } from '../tournament';
import { bracketView } from '../ui/bracketView';
import { qrCode, shareLink } from '../ui/share';
import { h, replaceChildren } from '../ui/dom';
import { killerList } from '../ui/killerView';
import { chooseTheme } from '../ui/theme';

/**
 * A read-only view for a TV or projector: the bracket scaled to fill the
 * screen, or everyone's lives in a game of Killer, updating as results come in.
 */
export const displayPage: PageFactory = ({ store, league }, { id }) => {
  const el = h('section', { class: 'display' });
  let tournament: Tournament | undefined;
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
      replaceChildren(
        el,
        h('h1', null, 'Tournament not found'),
        league.example && h('p', null, 'The example league starts again from scratch whenever the page is reloaded, so tournaments started in it don’t last.'),
        h('a', { class: 'button', href: leagueHref(league.code) }, 'Back to the tournaments'),
      );
      return;
    }
    const t = tournament;
    const names = playerNames(players);
    const state = isKiller(t) ? killerState(t) : undefined;
    const final = isKiller(t) ? killerStandings(state!) : standings(resolve(t.bracket));
    replaceChildren(
      el,
      h(
        'header',
        { class: 'display-head' },
        h('h1', null, t.name),
        final && h('p', { class: 'champion' }, `🏆 ${final[0].players.map((p) => names.get(p)).join(', ')} won!`),
        h('span', { class: 'spacer' }),
        // Only worth scanning when other phones can see the same data.
        store.online && h('div', { class: 'display-qr' }, qrCode(shareLink(league.code, id)), h('span', null, 'Follow on your phone')),
        // The footer, where Change theme usually is, isn't shown here.
        h('button', { class: 'link display-theme', onclick: () => chooseTheme() }, 'Change theme'),
        h('a', { class: 'display-close', href: leagueHref(league.code, `t/${id}`), title: 'Leave the big screen (Esc)' }, '✕'),
      ),
      final &&
        h(
          'ol',
          { class: 'display-standings' },
          podium(final).slice(1).map((s) => h('li', null, `${ordinal(s.place)} ${s.players.map((p) => names.get(p)).join(', ')}`)),
        ),
      isKiller(t)
        ? [
            !final && h('p', { class: 'killer-turn' }, `Turn: ${names.get(state!.turn!) ?? '?'}`),
            h('div', { class: 'display-killer' }, killerList(t, state!, names)),
          ]
        : h('div', { class: 'display-bracket' }, bracketView(t, { names })),
    );
    requestAnimationFrame(fit);
  };

  window.addEventListener('resize', fit);
  // Escape leaves, like ✕: a computer at the TV may have no other easy way out.
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && !document.querySelector('dialog[open]')) location.hash = leagueHref(league.code, `t/${id}`);
  };
  window.addEventListener('keydown', onKey);
  const stops = [
    store.watchPlayers((latest) => ((players = latest), render())),
    store.watchTournament(id, (latest) => ((tournament = latest), render())),
  ];
  return {
    el,
    dispose: () => {
      window.removeEventListener('resize', fit);
      window.removeEventListener('keydown', onKey);
      stops.forEach((stop) => stop());
    },
  };
};
