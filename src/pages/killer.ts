import { canEdit } from '../account';
import type { PageFactory } from '../app';
import { ordinal } from '../bracket/standings';
import { killerStandings, killerState, shoot, undoShot, type KillerState, type Shot } from '../killer';
import type { Player, PlayerId } from '../players';
import { isKiller, type KillerTournament } from '../tournament';
import { h, patchChildren, replaceChildren } from '../ui/dom';
import { toast } from '../ui/toast';
import { standingsCard, tournamentParts } from './tournamentParts';

/** How each shot is shown in a player's row, and read out to screen readers. */
const marks: Record<Shot, { mark: string; label: string }> = {
  keep: { mark: '✓', label: 'kept a life' },
  lose: { mark: '−', label: 'lost a life' },
  gain: { mark: '+', label: 'gained a life' },
};

/** A game of Killer: whose turn it is, everyone's lives, and buttons for what the shot did. */
export const killerPage: PageFactory = (ctx, { id }) => {
  const { store, accounts } = ctx;
  const el = h('section', { class: 'killer' });
  let game: KillerTournament | undefined;
  let players: Player[] = [];
  let account = accounts.current();
  const parts = tournamentParts(ctx, id, () => account);
  const name = (p: PlayerId | undefined) => players.find((x) => x.id === p)?.name ?? '?';

  /** Applies a change to the latest saved game; shows any problem. */
  const change = async (update: (t: KillerTournament) => KillerTournament): Promise<boolean> => {
    try {
      await store.updateTournament(id, (latest) => {
        if (latest.locked) throw new Error('This tournament is finished and locked.');
        return isKiller(latest) ? update(latest) : latest;
      });
      return true;
    } catch (e) {
      toast((e as Error).message);
      return false;
    }
  };

  // No question first: a game moves quickly, and Undo puts a wrong tap right.
  const record = (shot: Shot) => {
    const seen = game!.shots.length;
    void change((latest) => shoot(latest, shot, seen));
  };
  const undo = () => {
    const seen = game!.shots.length;
    const last = killerState(game!).turns.at(-1);
    if (!last) return;
    void change((latest) => undoShot(latest, seen)).then((done) => done && toast(`Took back ${name(last.player)}’s shot.`));
  };

  const lives = (n: number) =>
    h('span', { class: 'lives', 'aria-label': `${n} ${n === 1 ? 'life' : 'lives'}` }, n <= 5 ? '♥'.repeat(n) : `♥ ${n}`);

  const row = (state: KillerState, player: PlayerId, places: Map<PlayerId, number>) => {
    const left = state.lives.get(player)!;
    const place = places.get(player);
    const shots = state.turns.filter((t) => t.player === player);
    return h(
      'li',
      { class: `killer-player${state.turn === player ? ' turn' : ''}${left <= 0 ? ' out' : ''}` },
      h('span', { class: 'name' }, name(player)),
      left > 0 ? lives(left) : h('span', { class: 'muted' }, place ? `Out · ${ordinal(place)}` : 'Out'),
      shots.length > 0 &&
        h(
          'span',
          { class: 'shots' },
          shots.map((t) => h('span', { class: `shot shot-${t.shot}`, title: `Round ${t.round}: ${marks[t.shot].label}` }, marks[t.shot].mark)),
        ),
    );
  };

  const render = () => {
    const missing = parts.gone(game);
    if (missing) return void replaceChildren(el, missing);
    const t = game!;
    const state = killerState(t);
    const final = killerStandings(state);
    const places = new Map((final ?? []).map((s) => [s.players[0], s.place]));
    // Those still in come first, in shooting order; then those out, best first.
    const still = t.players.filter((p) => state.lives.get(p)! > 0);
    const out = [...state.out].reverse();
    const editable = canEdit(account) && !t.locked;
    const button = (shot: Shot, label: string) => h('button', { class: `killer-${shot}`, onclick: () => record(shot) }, label);
    patchChildren(
      el,
      parts.header(t),
      final && standingsCard(final, new Map(players.map((p) => [p.id, p.name]))),
      final && parts.lockPanel(t),
      !final && h('p', { class: 'killer-turn' }, `Turn: ${name(state.turn)}`, h('span', { class: 'muted' }, ` · round ${state.round}`)),
      !final && editable && h('p', { class: 'muted small' }, 'After each shot, tap what happened. Undo takes back the last one.'),
      h('ol', { class: 'killer-players' }, [...still, ...out].map((p) => row(state, p, places))),
      editable &&
        h(
          'div',
          { class: 'killer-actions' },
          h('button', { onclick: undo, disabled: t.shots.length === 0 }, '↶ Undo'),
          !final && [button('keep', '✓ Keep'), button('lose', '− Lose'), button('gain', '+ Gain')],
        ),
      editable && parts.moreOptions,
    );
  };

  const stops = [
    accounts.watch((latest) => ((account = latest), render())),
    store.watchPlayers((latest) => ((players = latest), render())),
    store.watchTournament(id, (latest) => ((game = latest && isKiller(latest) ? latest : undefined), render())),
  ];
  return { el, dispose: () => stops.forEach((stop) => stop()) };
};
