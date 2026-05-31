import type { PageFactory } from '../app';
import {
  canReturn,
  canUndo,
  recordResult,
  resolve,
  returnPlayer,
  stillIn,
  undoResult,
  withdraw,
  type MatchView,
} from '../bracket/resolve';
import { addToLosers, addToWinners } from '../bracket/late';
import { mixDraw, notYetPlayed, rebuild } from '../bracket/rebuild';
import { ordinal, standings } from '../bracket/standings';
import type { Bracket } from '../bracket/types';
import { cleanName, createPlayer, findByName, nameProblem, setHidden, sortByName, type Player, type PlayerId } from '../players';
import { everyone, type Tournament } from '../tournament';
import { bracketView } from '../ui/bracketView';
import { choiceDialog, confirmDialog, promptDialog } from '../ui/dialog';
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
      else lines.push(`${name(seats[0])} waits, then plays in match ${view.match.number} (round ${view.match.round})`);
    }
    return h('ul', { class: 'preview' }, lines.map((line) => h('li', null, line)));
  };

  const mix = async () => {
    const t = tournament!;
    const mixed = mixDraw(t.bracket, t.players, t.lateLosers);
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
      const bracket = rebuild(latest.bracket, mixed.draw, latest.lateLosers);
      if (!bracket) throw new Error('A game was played in the meantime. Try mixing again.');
      const undo = { label: 'Undo the mix', players: latest.players, lateLosers: latest.lateLosers };
      return { ...latest, players: mixed.draw, bracket, undo };
    });
  };

  const undoChange = async () => {
    const label = tournament?.undo?.label ?? 'Undo';
    const ok = await confirmDialog({
      title: `${label}?`,
      message: 'The games go back to how they were before.',
      confirm: label,
    });
    if (!ok) return;
    await change((latest) => {
      const before = latest.undo;
      const bracket = before && rebuild(latest.bracket, before.players, before.lateLosers);
      if (!before || !bracket) throw new Error('Games played since then depend on it, so it can’t be undone.');
      return { ...latest, players: before.players, lateLosers: before.lateLosers, bracket, undo: undefined };
    });
  };

  /** "Fay plays Bob in match 5 (round 1)", for a player just placed in a bracket. */
  const wherePlays = (bracket: Bracket, player: PlayerId, playerName: string) => {
    const views = resolve(bracket);
    const view = [...views.values()].find((v) => v.match.slots.some((s) => 'seat' in s && s.seat === player))!;
    const i = view.match.slots.findIndex((s) => 'seat' in s && s.seat === player);
    const other = view.match.slots[1 - i];
    const opponent = view.players[1 - i]
      ? name(view.players[1 - i])
      : 'winnerOf' in other
        ? `the winner of match ${views.get(other.winnerOf)!.match.number}`
        : 'loserOf' in other
          ? `the loser of match ${views.get(other.loserOf)!.match.number}`
          : '?';
    const round = view.match.side === 'L' ? `losers round ${view.match.round}` : `round ${view.match.round}`;
    return `${playerName} plays ${opponent} in match ${view.match.number} (${round}).`;
  };

  const addLate = async () => {
    const t = tournament!;
    const inIt = new Set(everyone(t));
    const outside = sortByName(players.filter((p) => !inIt.has(p.id)));
    const typed = await promptDialog({
      title: 'Add a late player',
      label: 'Name',
      confirm: 'Next',
      suggestions: outside.map((p) => p.name),
      check: (value) => {
        if (!cleanName(value)) return 'Enter a name.';
        const existing = findByName(players, value);
        if (existing && inIt.has(existing.id)) return `${existing.name} is already playing.`;
        return existing ? null : nameProblem(players, value);
      },
    });
    if (typed === null) return;
    const existing = findByName(players, typed);
    const player = existing ?? createPlayer(players, typed);
    const late = t.lateLosers ?? [];

    const winners = addToWinners(t.bracket, t.players, player.id, late);
    const losers = addToLosers(t.bracket, t.players, player.id, late);
    if (!winners && !losers) return toast(`It’s too late to fit ${player.name} in without changing games already played.`);
    const where = await choiceDialog({
      title: `Add ${player.name}`,
      message: h(
        'div',
        null,
        winners && h('p', null, h('strong', null, 'Winners bracket: '), wherePlays(winners.bracket, player.id, player.name)),
        losers &&
          h(
            'p',
            null,
            h('strong', null, 'Losers bracket: '),
            wherePlays(losers.bracket, player.id, player.name),
            ' They start with one loss, so one more and they’re out.',
          ),
        h('p', { class: 'muted' }, 'Games already played stay as they are. You can undo this afterwards.'),
      ),
      choices: [
        ...(winners ? [{ value: 'W', label: 'Winners bracket' }] : []),
        ...(losers ? [{ value: 'L', label: 'Losers bracket' }] : []),
      ],
    });
    if (!where) return;
    if (!existing) await store.savePlayer(player);
    else if (existing.hidden) await store.savePlayer(setHidden(existing, false));
    await change((latest) => {
      const lateNow = latest.lateLosers ?? [];
      const undo = { label: `Undo adding ${player.name}`, players: latest.players, lateLosers: lateNow };
      if (where === 'W') {
        const again = addToWinners(latest.bracket, latest.players, player.id, lateNow);
        if (again) return { ...latest, players: again.draw, bracket: again.bracket, undo };
      } else {
        const again = addToLosers(latest.bracket, latest.players, player.id, lateNow);
        if (again) return { ...latest, lateLosers: again.lateLosers, bracket: again.bracket, undo };
      }
      throw new Error('A game was played in the meantime. Try adding them again.');
    });
  };

  const withdrawPlayer = async () => {
    const t = tournament!;
    const inIt = stillIn(t.bracket, everyone(t));
    const picked = await choiceDialog({
      title: 'Who is leaving?',
      message: 'Their games that haven’t been played are given to their opponents.',
      choices: sortByName(inIt.map((id) => ({ id, name: name(id) }))).map((p) => ({ value: p.id, label: p.name })),
      list: true,
    });
    if (!picked) return;
    await change((latest) => ({ ...latest, bracket: withdraw(latest.bracket, picked) }));
  };

  const bringBack = async (player: PlayerId) => {
    const ok = await confirmDialog({
      title: `Bring ${name(player)} back?`,
      message: 'Their games that were given away go back to not played.',
      confirm: 'Bring them back',
    });
    if (ok) await change((latest) => ({ ...latest, bracket: returnPlayer(latest.bracket, player) }));
  };

  const tools = (t: Tournament) => {
    const canMix = notYetPlayed(t.bracket, t.players).length >= 2;
    const canUndo = t.undo !== undefined && rebuild(t.bracket, t.undo.players, t.undo.lateLosers) !== undefined;
    return h(
      'div',
      { class: 'row tools' },
      h('button', { onclick: addLate }, 'Add late player'),
      canMix && h('button', { onclick: mix }, 'Mix up players who haven’t played'),
      canUndo && h('button', { onclick: undoChange }, t.undo!.label),
      h('button', { onclick: withdrawPlayer }, 'Withdraw a player'),
      (t.bracket.withdrawn ?? [])
        .filter((p) => canReturn(t.bracket, p))
        .map((p) => h('button', { onclick: () => bringBack(p) }, `Bring back ${name(p)}`)),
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
