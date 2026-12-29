import { canEdit } from '../account';
import type { PageFactory } from '../app';
import { killerStandings, killerState, shoot, undoShot, type Shot } from '../killer';
import type { Player, PlayerId } from '../players';
import { markEnd } from '../lock';
import { isKiller, type KillerTournament } from '../tournament';
import { h, patchChildren, replaceChildren } from '../ui/dom';
import { killerList, shotIcon } from '../ui/killerView';
import { toast } from '../ui/toast';
import { standingsCard, tournamentParts } from './tournamentParts';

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
        return isKiller(latest) ? markEnd(update(latest)) : latest;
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
    if (!last) return toast('Nothing to undo yet: no shots have been taken.');
    void change((latest) => undoShot(latest, seen)).then((done) => done && toast(`Took back ${name(last.player)}’s shot.`));
  };

  const render = () => {
    const missing = parts.gone(game);
    if (missing) return void replaceChildren(el, missing);
    const t = game!;
    const state = killerState(t);
    const final = killerStandings(state);
    const names = new Map(players.map((p) => [p.id, p.name]));
    const editable = canEdit(account) && !t.locked;
    // The shot's coloured mark and the word stay on one line together.
    const button = (shot: Shot, label: string) => h('button', { class: `killer-${shot}`, onclick: () => record(shot) }, shotIcon(shot), label);
    patchChildren(
      el,
      parts.header(t),
      final && standingsCard(final, names),
      final && parts.lockPanel(t),
      !final && h('p', { class: 'killer-turn' }, `Turn: ${name(state.turn)}`, h('span', { class: 'muted' }, ` · round ${state.round}`)),
      !final && editable && h('p', { class: 'muted small' }, 'After each shot, tap what happened. Undo takes back the last one.'),
      killerList(t, state, names),
      editable &&
        h(
          'div',
          { class: 'killer-actions' },
          h('button', { onclick: undo }, h('span', { 'aria-hidden': 'true' }, '↶'), 'Undo'),
          !final && [button('keep', 'Keep'), button('lose', 'Lose'), button('gain', 'Gain')],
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
