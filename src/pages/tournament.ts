import { bracketZoom, type Zoom } from '../ui/zoom';
import { chooseTutorial } from '../tour/choose';
import { goToLeague, leagueHref } from '../paths';
import { canEdit } from '../account';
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
import { rebuild } from '../bracket/rebuild';
import { ordinal, podium, standings } from '../bracket/standings';
import type { Bracket } from '../bracket/types';
import { cleanName, createPlayer, findByName, nameProblem, setHidden, sortByName, type Player, type PlayerId } from '../players';
import { canUnlock, finish, unlock, unlockableUntil } from '../lock';
import { canEditPlayers, editPlayers, everyone, isKiller, playing, type BracketTournament } from '../tournament';
import { bracketFrom, bracketView, packBracket, updateBracket, type BracketViewOptions } from '../ui/bracketView';
import { choiceDialog, confirmDialog, nameDialog, open } from '../ui/dialog';
import { playerPicker } from '../ui/playerPicker';
import { h, patchChildren, replaceChildren } from '../ui/dom';
import { qrCode, shareLink } from '../ui/share';
import { toast } from '../ui/toast';
import { canRestore, isDeleted, moveToTrash, restore } from '../trash';

export const tournamentPage: PageFactory = ({ store, accounts, league }, { id }) => {
  const el = h('section');
  let tournament: BracketTournament | undefined;
  let players: Player[] = [];
  let account = accounts.current();

  const name = (id: PlayerId | undefined) => players.find((p) => p.id === id)?.name ?? '?';

  /** Applies a change to the latest saved tournament; shows any problem. */
  const change = async (update: (t: BracketTournament) => BracketTournament) => {
    try {
      await store.updateTournament(id, (latest) => {
        if (latest.locked) throw new Error('This tournament is finished and locked.');
        return isKiller(latest) ? latest : update(latest);
      });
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
    const typed = await nameDialog({
      title: 'Add a late player',
      confirm: 'Next',
      names: outside.filter((p) => !p.hidden).map((p) => p.name),
      moreNames: outside.filter((p) => p.hidden).map((p) => p.name),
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
    else if (existing.hidden) await store.updatePlayer(existing.id, (latest) => setHidden(latest, false));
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

  /** Before the first result, the list can be changed as if the tournament was being started. */
  const changePlayers = () => {
    const before = playing(tournament!);
    const chosen = new Set(before);
    const save = h('button', { value: 'ok', class: 'primary' }, 'Save');
    const picker = playerPicker({
      chosen,
      save: (player) => store.savePlayer(player),
      onChange: () => (save.disabled = chosen.size < 2),
    });
    const dialog: HTMLDialogElement = h(
      'dialog',
      { class: 'dialog' },
      h(
        'form',
        { method: 'dialog', class: 'edit-players' },
        h('h2', { tabindex: -1, autofocus: true }, 'Edit players'),
        h('p', { class: 'muted small' }, 'You can do this until the first result is recorded. Changing the players can change who plays whom.'),
        ...picker.el,
        h('div', { class: 'dialog-actions' }, h('button', { type: 'button', onclick: () => dialog.close('cancel') }, 'Cancel'), save),
      ),
    );
    const stop = store.watchPlayers((latest) => picker.setPlayers(latest));
    open(dialog, () => {
      stop();
      if (dialog.returnValue === 'ok') void savePlayers(before, chosen);
    });
  };

  const savePlayers = async (before: PlayerId[], chosen: Set<PlayerId>) => {
    const add = [...chosen].filter((p) => !before.includes(p));
    const remove = before.filter((p) => !chosen.has(p));
    if (add.length === 0 && remove.length === 0) return;
    await change((latest) => editPlayers(latest, { add, remove }));
    // Someone hidden is playing again, so they're back on the list.
    for (const player of players) {
      if (player.hidden && add.includes(player.id)) await store.updatePlayer(player.id, (latest) => setHidden(latest, false));
    }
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

  const tools = (t: BracketTournament) => {
    const canUndo = t.undo !== undefined && rebuild(t.bracket, t.undo.players, t.undo.lateLosers) !== undefined;
    return h(
      'div',
      { class: 'row tools' },
      h('button', { onclick: addLate }, 'Add late player'),
      canUndo && h('button', { onclick: undoChange }, t.undo!.label),
      h('button', { onclick: withdrawPlayer }, 'Withdraw a player'),
      canEditPlayers(t) && h('button', { onclick: changePlayers }, 'Edit players'),
      (t.bracket.withdrawn ?? [])
        .filter((p) => canReturn(t.bracket, p))
        .map((p) => h('button', { onclick: () => bringBack(p) }, `Bring back ${name(p)}`)),
    );
  };

  const finishIt = async () => {
    const ok = await confirmDialog({
      title: 'Finish and lock the tournament?',
      message:
        'Nothing can be changed once it’s locked, and the results count towards ratings. ' +
        'If something is wrong, it can be unlocked again for the next 24 hours.',
      confirm: 'Finish and lock',
    });
    if (ok) await change((latest) => finish(latest));
  };

  const unlockIt = async () => {
    const ok = await confirmDialog({
      title: 'Unlock the tournament?',
      message: 'Results can be changed again. Its games stop counting towards ratings until it’s locked again.',
      confirm: 'Unlock',
    });
    if (!ok) return;
    try {
      await store.updateTournament(id, (latest) => unlock(latest, account));
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const lockPanel = (t: BracketTournament) => {
    if (!t.locked) {
      if (!canEdit(account)) return null;
      return h(
        'div',
        { class: 'row tools' },
        h('button', { class: 'primary', onclick: finishIt }, 'Finish and lock'),
        h('span', { class: 'muted' }, 'Lock it when everyone agrees the results are right.'),
      );
    }
    if (!canUnlock(t, account)) {
      return canEdit(account) ? h('p', { class: 'muted small' }, 'Spotted a mistake? The app’s owner can unlock it.') : null;
    }
    const until = unlockableUntil(t);
    const note =
      account.role === 'owner'
        ? 'As the owner you can unlock it at any time.'
        : `It can be unlocked until ${new Date(until!).toLocaleString(undefined, { weekday: 'long', hour: 'numeric', minute: '2-digit' })}.`;
    return h('div', { class: 'row tools' }, h('button', { onclick: unlockIt }, 'Unlock'), h('span', { class: 'muted' }, note));
  };

  const share = async () => {
    const link = shareLink(league.code, id);
    const copy = h('button', {
      type: 'button',
      onclick: async () => {
        try {
          await navigator.clipboard.writeText(link);
          copy.textContent = 'Copied';
        } catch {
          toast('Couldn’t copy. Select the link and copy it instead.');
        }
      },
    }, 'Copy link');
    await confirmDialog({
      title: 'Share this tournament',
      message: h(
        'div',
        { class: 'share' },
        qrCode(link),
        h('p', null, 'Scan the code, or send the link:'),
        h('div', { class: 'row' }, h('input', { type: 'text', value: link, readonly: true, class: 'share-link', onfocus: (e: Event) => (e.target as HTMLInputElement).select() }), copy),
        !store.online &&
          h(
            'p',
            { class: 'muted small' },
            'For now everything is saved on this device only, so the link only works here. ',
            'Once the app has an online backend, anyone who opens it will see the bracket update live.',
          ),
      ),
      confirm: 'Done',
      cancel: false,
    });
  };

  const remove = async () => {
    const ok = await confirmDialog({
      title: 'Delete this tournament?',
      message: 'You can bring it back from the tournaments page for the next 2 days.',
      confirm: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      await store.updateTournament(id, (latest) => moveToTrash(latest));
      goToLeague(league.code);
      toast('Tournament deleted. It can be brought back for 2 days.');
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const undelete = async () => {
    try {
      await store.updateTournament(id, (latest) => restore(latest));
    } catch (e) {
      toast((e as Error).message);
    }
  };

  // How far the bracket is zoomed, kept as the page redraws.
  let bracketZoomed: Zoom = 1;
  // Where the screen's left edge is on the bracket (at full size), kept as the
  // page redraws; it opens at the first round with a game to play.
  let bracketAt: number | 'playing' = 'playing';
  let fitBracket = () => {};
  // Turning the phone changes how much fits.
  const onResize = () => fitBracket();
  window.addEventListener('resize', onResize);
  // The bracket with its zoom buttons, kept from one drawing to the next so
  // new results only change the matches they're in.
  let shown: { area: HTMLElement; bracket: HTMLElement } | undefined;
  let moreOptions: HTMLElement | undefined;

  /** Draws the bracket afresh; `place` scrolls it to where it was, once it's on the page. */
  const drawBracket = (t: BracketTournament, options: BracketViewOptions) => {
    const bracket = bracketView(t, { ...options, from: bracketAt });
    // Once scrolling or zooming stops, the rounds out of sight on the left are
    // left out, and the rest pack together.
    let settle = 0;
    const repack = () => {
      if (zoom.busy() || !bracket.isConnected) return;
      bracketAt = bracket.scrollLeft / zoom.scale();
      packBracket(bracket, bracketAt, (shift) => {
        zoom.fit();
        window.scrollBy(0, -shift * zoom.scale());
      });
    };
    // A little longer after a zoom, so a second quick press of − or + comes first.
    const settleSoon = (wait = 150) => {
      clearTimeout(settle);
      settle = window.setTimeout(repack, wait);
    };
    bracket.addEventListener('scroll', () => settleSoon(), { passive: true });
    const zoom = bracketZoom(bracket, bracketZoomed, (zoomed) => {
      bracketZoomed = zoomed;
      settleSoon(400);
    });
    fitBracket = zoom.fit;
    // The zoom buttons stay at the top of the screen while the bracket is on it.
    const area = h('div', { class: 'bracket-area' }, zoom.controls, bracket);
    const place = () => {
      zoom.fit();
      bracketAt = bracketFrom(bracket);
      bracket.scrollLeft = bracketAt * zoom.scale();
    };
    return { area, bracket, place };
  };

  const render = () => {
    if (!tournament) {
      shown = undefined;
      replaceChildren(el, h('h1', null, 'Tournament not found'), h('a', { class: 'button', href: leagueHref(league.code) }, 'Back to the tournaments'));
      return;
    }
    const t = tournament;
    if (isDeleted(t)) {
      shown = undefined;
      replaceChildren(
        el,
        h('a', { class: 'button back', href: leagueHref(league.code) }, h('span', { 'aria-hidden': 'true' }, '←'), 'All tournaments'),
        h('h1', null, t.name),
        h('p', null, 'This tournament has been deleted.'),
        canRestore(t) && canEdit(account) && h('button', { class: 'primary', onclick: undelete }, 'Bring it back'),
      );
      return;
    }
    const names = new Map(players.map((p) => [p.id, p.name]));
    const final = standings(resolve(t.bracket));
    const editable = canEdit(account) && !t.locked;
    const options: BracketViewOptions = {
      names,
      onPick: editable ? pick : undefined,
      onUndo: editable ? undo : undefined,
      canUndo: (view) => canUndo(t.bracket, view.match.id),
    };
    // New results change just their matches; a bracket of a new shape is drawn again.
    const kept = shown?.area.parentNode === el && updateBracket(shown.bracket, t, options);
    const fresh = kept ? undefined : drawBracket(t, options);
    if (fresh) shown = fresh;
    // Tucked away, so it takes a deliberate tap to even see it.
    moreOptions ??= h(
      'details',
      { class: 'more-options' },
      h('summary', null, 'More options'),
      h('div', { class: 'danger-zone' }, h('button', { class: 'danger', onclick: remove }, 'Delete this tournament')),
    );
    // Only the parts that changed are swapped, so the page doesn't move.
    patchChildren(
      el,
      h(
        'div',
        { class: 'row' },
        h('a', { class: 'button back', href: leagueHref(league.code) }, h('span', { 'aria-hidden': 'true' }, '←'), 'All tournaments'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'link', onclick: () => chooseTutorial() }, 'Website tutorial'),
      ),
      h(
        'div',
        { class: 'row' },
        h('h1', null, t.name),
        t.locked && h('span', { class: 'badge' }, '🔒 Locked'),
        h('span', { class: 'spacer' }),
        // Kept together, so on a phone they wrap onto a line of their own.
        h(
          'div',
          { class: 'tournament-actions' },
          h('button', { onclick: share }, 'Share'),
          h('a', { class: 'button', href: leagueHref(league.code, `t/${t.id}/display`) }, 'Big screen'),
        ),
      ),
      final && standingsCard(final, names),
      final && lockPanel(t),
      !final && editable && h('p', { class: 'muted' }, "When a game finishes, tap the winner's name."),
      !final && editable && tools(t),
      shown!.area,
      editable && moreOptions,
    );
    fresh?.place();
  };

  const stops = [
    accounts.watch((latest) => ((account = latest), render())),
    store.watchPlayers((latest) => ((players = latest), render())),
    store.watchTournament(id, (latest) => ((tournament = latest && !isKiller(latest) ? latest : undefined), render())),
  ];
  return {
    el,
    dispose: () => {
      stops.forEach((stop) => stop());
      window.removeEventListener('resize', onResize);
    },
  };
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
      podium(list).map((s) =>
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
