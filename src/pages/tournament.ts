import type { PageFactory } from '../app';
import { canUndo, recordResult, resolve, undoResult, type MatchView } from '../bracket/resolve';
import { mixDraw, notYetPlayed, rebuild } from '../bracket/rebuild';
import { ordinal, standings } from '../bracket/standings';
import type { Bracket } from '../bracket/types';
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

  /** The round-1 games and waiting player among `who`, for previews. */
  const firstRound = (bracket: Bracket, who: PlayerId[]) => {
    const lines: string[] = [];
    for (const view of resolve(bracket).values()) {
      const seats = view.match.slots.flatMap((s) => ('seat' in s ? [s.seat] : []));
      if (view.match.side !== 'W' || !seats.some((p) => who.includes(p))) continue;
      if (seats.length === 2) lines.push(`Match ${view.match.number}: ${name(seats[0])} v ${name(seats[1])}`);
      else lines.push(`${name(seats[0])} waits, then plays in match ${view.match.number}`);
    }
    return h('ul', { class: 'preview' }, lines.map((line) => h('li', null, line)));
  };

  const mix = async () => {
    const t = tournament!;
    const mixed = mixDraw(t.bracket, t.players);
    if (!mixed) return toast('There is nobody left to mix up.');
    const ok = await confirmDialog({
      title: 'Mix up the players who haven’t played?',
      message: h(
        'div',
        null,
        h('p', null, 'The new games would be:'),
        firstRound(mixed.bracket, notYetPlayed(t.bracket, t.players)),
        h('p', { class: 'muted' }, 'Games already played stay as they are. You can undo the mix afterwards.'),
      ),
      confirm: 'Mix them up',
    });
    if (!ok) return;
    await change((latest) => {
      const bracket = rebuild(latest.bracket, mixed.draw);
      if (!bracket) throw new Error('A game was played in the meantime. Try mixing again.');
      return { ...latest, players: mixed.draw, bracket, previousDraw: latest.players };
    });
  };

  const undoMix = async () => {
    const ok = await confirmDialog({
      title: 'Undo the mix?',
      message: 'The games go back to how they were before the mix.',
      confirm: 'Undo the mix',
    });
    if (!ok) return;
    await change((latest) => {
      const bracket = latest.previousDraw && rebuild(latest.bracket, latest.previousDraw);
      if (!bracket) throw new Error('Games played since the mix depend on it, so it can’t be undone.');
      return { ...latest, players: latest.previousDraw!, bracket, previousDraw: undefined };
    });
  };

  const tools = (t: Tournament) => {
    const canMix = notYetPlayed(t.bracket, t.players).length >= 2;
    const canUndoMix = t.previousDraw !== undefined && rebuild(t.bracket, t.previousDraw) !== undefined;
    if (!canMix && !canUndoMix) return null;
    return h(
      'div',
      { class: 'row tools' },
      canMix && h('button', { onclick: mix }, 'Mix up players who haven’t played'),
      canUndoMix && h('button', { onclick: undoMix }, 'Undo the mix'),
    );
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
      !final && tools(tournament),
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
