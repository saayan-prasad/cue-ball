import type { PageFactory } from '../app';
import { canUndo, recordResult, resolve, undoResult, type MatchView } from '../bracket/resolve';
import { ordinal, standings } from '../bracket/standings';
import type { Player, PlayerId } from '../players';
import type { Tournament } from '../tournament';
import { bracketView } from '../ui/bracketView';
import { confirmDialog } from '../ui/dialog';
import { h, replaceChildren } from '../ui/dom';
import { toast } from '../ui/toast';

export const tournamentPage: PageFactory = ({ store }, { id }) => {
  const el = h('section');
  let tournament: Tournament | undefined;
  let players: Player[] = [];

  const name = (id: PlayerId | undefined) => players.find((p) => p.id === id)?.name ?? '?';

  /** Applies a change to the latest saved tournament; shows any problem. */
  const change = async (update: (t: Tournament) => Tournament) => {
    try {
      await store.updateTournament(id, update);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const pick = async (view: MatchView, winner: PlayerId) => {
    const loser = view.players.find((p) => p !== winner);
    const ok = await confirmDialog({
      title: `${name(winner)} won?`,
      message: `${name(winner)} beat ${name(loser)}.`,
      confirm: `Yes, ${name(winner)} won`,
    });
    if (ok) await change((t) => ({ ...t, bracket: recordResult(t.bracket, view.match.id, winner) }));
  };

  const undo = async (view: MatchView) => {
    const ok = await confirmDialog({
      title: 'Undo this result?',
      message: `${name(view.winner)} beat ${name(view.loser)}. The game will go back to not played.`,
      confirm: 'Undo',
      danger: true,
    });
    if (ok) await change((t) => ({ ...t, bracket: undoResult(t.bracket, view.match.id) }));
  };

  const render = () => {
    if (!tournament) {
      replaceChildren(el, h('h1', null, 'Tournament not found'), h('a', { href: '#/' }, 'Back to the tournaments'));
      return;
    }
    const names = new Map(players.map((p) => [p.id, p.name]));
    const final = standings(resolve(tournament.bracket));
    replaceChildren(
      el,
      h('h1', null, tournament.name),
      final
        ? standingsCard(final, names)
        : h('p', { class: 'muted' }, "When a game finishes, tap the winner's name."),
      bracketView(tournament, {
        names,
        onPick: pick,
        onUndo: undo,
        canUndo: (view) => canUndo(tournament!.bracket, view.match.id),
      }),
    );
  };

  const stops = [
    store.watchPlayers((latest) => ((players = latest), render())),
    store.watchTournament(id, (latest) => ((tournament = latest), render())),
  ];
  return { el, dispose: () => stops.forEach((stop) => stop()) };
};

function standingsCard(list: { place: number; players: PlayerId[] }[], names: Map<PlayerId, string>): HTMLElement {
  const [winner] = list;
  return h(
    'section',
    { class: 'card standings' },
    h('p', { class: 'champion' }, `🏆 ${winner.players.map((p) => names.get(p) ?? '?').join(', ')} won!`),
    h(
      'ol',
      null,
      list.map((s) =>
        h(
          'li',
          null,
          h('span', { class: 'place' }, s.players.length > 1 ? `=${ordinal(s.place)}` : ordinal(s.place)),
          h('span', null, s.players.map((p) => names.get(p) ?? '?').join(', ')),
        ),
      ),
    ),
  );
}
