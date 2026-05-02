import type { PageFactory } from '../app';
import type { Player } from '../players';
import type { Tournament } from '../tournament';
import { bracketView } from '../ui/bracketView';
import { h, replaceChildren } from '../ui/dom';

export const tournamentPage: PageFactory = ({ store }, { id }) => {
  const el = h('section');
  let tournament: Tournament | undefined;
  let players: Player[] = [];

  const render = () => {
    if (!tournament) {
      replaceChildren(el, h('h1', null, 'Tournament not found'), h('a', { href: '#/' }, 'Back to the tournaments'));
      return;
    }
    const names = new Map(players.map((p) => [p.id, p.name]));
    replaceChildren(
      el,
      h('h1', null, tournament.name),
      bracketView(tournament, { names }),
    );
  };

  const stops = [
    store.watchPlayers((latest) => ((players = latest), render())),
    store.watchTournament(id, (latest) => ((tournament = latest), render())),
  ];
  return { el, dispose: () => stops.forEach((stop) => stop()) };
};
