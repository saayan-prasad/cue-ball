import { bracketZoom, type Zoom } from '../ui/zoom';
import { canEdit } from '../account';
import type { PageFactory } from '../app';
import {
  canReturn,
  canUndo,
  recordClash,
  recordResult,
  resolve,
  returnPlayer,
  stillIn,
  undoClash,
  undoResult,
  withdraw,
  type MatchView,
} from '../bracket/resolve';
import { addToLosers, addToWinners } from '../bracket/late';
import { rebuild } from '../bracket/rebuild';
import { standings } from '../bracket/standings';
import type { Bracket } from '../bracket/types';
import { cleanName, createPlayer, inLeague, keptIds, keptPlayer, lookalike, namedAs, playerNames, nameProblem, PICK_TWO, setHidden, sortByName, type Player, type PlayerId } from '../players';
import { canEditPlayers, editPlayers, everyone, isKiller, playing, type BracketTournament } from '../tournament';
import { bracketFrom, bracketView, packBracket, updateBracket, type BracketViewOptions } from '../ui/bracketView';
import { choiceDialog, confirmDialog, nameDialog, open } from '../ui/dialog';
import { askLookalike } from '../ui/lookalike';
import { playerPicker } from '../ui/playerPicker';
import { h, patchChildren, replaceChildren } from '../ui/dom';
import { toast } from '../ui/toast';
import { markEnd } from '../lock';
import { standingsCard, tournamentParts } from './tournamentParts';

export const bracketPage: PageFactory = (ctx, { id }) => {
  const { store, accounts } = ctx;
  const el = h('section');
  let tournament: BracketTournament | undefined;
  let players: Player[] = [];
  let account = accounts.current();

  // What every kind of tournament's page has.
  const parts = tournamentParts(ctx, id, () => account);

  const name = (id: PlayerId | undefined) => (id && playerNames(players).get(id)) ?? '?';

  /** Applies a change to the latest saved tournament; shows any problem. */
  const change = async (update: (t: BracketTournament) => BracketTournament) => {
    try {
      await store.updateTournament(id, (latest) => {
        if (latest.locked) throw new Error('This tournament is finished and locked.');
        return isKiller(latest) ? latest : markEnd(update(latest));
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
    if (!ok) return;
    await change((t) => {
      // Another phone may have recorded or undone something while the question was open.
      const clash = recordClash(t.bracket, view.match.id, winner, name);
      if (clash) throw new Error(clash);
      return { ...t, bracket: recordResult(t.bracket, view.match.id, winner) };
    });
  };

  const undo = async (view: MatchView) => {
    const ok = await confirmDialog({
      title: 'Undo this result?',
      message: `${name(view.winner)} beat ${name(view.loser)}. The game will go back to not played.`,
      confirm: 'Undo',
      danger: true,
    });
    if (!ok) return;
    await change((t) => {
      const clash = undoClash(t.bracket, view.match.id);
      if (clash) throw new Error(clash);
      return { ...t, bracket: undoResult(t.bracket, view.match.id) };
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
      if (!before) throw new Error('That was already undone on another phone.');
      const bracket = rebuild(latest.bracket, before.players, before.lateLosers);
      if (!bracket) throw new Error('Games played since then depend on it, so it can’t be undone.');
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
    // Someone joined into another player is that player (see join.ts).
    const kept = keptIds(players);
    const inIt = new Set(everyone(t).map(kept));
    const outside = sortByName(inLeague(players).filter((p) => !inIt.has(p.id)));
    const typed = await nameDialog({
      title: 'Add a late player',
      confirm: 'Next',
      names: outside.filter((p) => !p.hidden).map((p) => p.name),
      moreNames: outside.filter((p) => p.hidden).map((p) => p.name),
      check: (value) => {
        if (!cleanName(value)) return 'Enter a name.';
        const named = namedAs(players, value);
        const existing = named && keptPlayer(players, named);
        if (existing && inIt.has(existing.id)) return `${existing.name} is already playing.`;
        // A lookalike ("CÉLINE" when there's a Céline) is asked about next.
        return existing || lookalike(players, value) ? null : nameProblem(players, value);
      },
    });
    if (typed === null) return;
    let name = typed;
    const named = namedAs(players, name);
    let existing = named && keptPlayer(players, named);
    const like = existing ? undefined : lookalike(players, name);
    if (like) {
      // "Celine" or "CÉLINE" when there's a Céline: most likely her.
      const answer = await askLookalike(name, like, () => players);
      if (answer.kind === 'left' || answer.kind === 'cancel') return;
      if (answer.kind === 'same') existing = keptPlayer(players, like);
      else name = answer.name;
    }
    if (existing && inIt.has(existing.id)) return toast(`${existing.name} is already playing.`);
    const player = existing ?? createPlayer(players, name);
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
      noDefault: true,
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
    const tooFew = h('p', { class: 'error', role: 'alert' });
    const picker = playerPicker({
      chosen,
      save: (player) => store.savePlayer(player),
      onChange: () => chosen.size >= 2 && (tooFew.textContent = ''),
    });
    const dialog: HTMLDialogElement = h(
      'dialog',
      { class: 'dialog' },
      h(
        'form',
        {
          method: 'dialog',
          class: 'edit-players',
          // Save is never greyed out: with too few players it says why.
          onsubmit: (event: SubmitEvent) => {
            if (chosen.size >= 2) return;
            event.preventDefault();
            tooFew.textContent = PICK_TWO;
          },
        },
        h('h2', { tabindex: -1, autofocus: true }, 'Edit players'),
        h('p', { class: 'muted small' }, 'You can do this until the first result is recorded. Changing the players can change who plays whom.'),
        ...picker.el,
        tooFew,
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
      noDefault: true,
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

  // Whether the tournament was over when last drawn (undefined before the first time).
  let wasOver: boolean | undefined;

  const render = () => {
    const missing = parts.gone(tournament);
    if (missing) {
      shown = undefined;
      replaceChildren(el, missing);
      return;
    }
    const t = tournament!;
    const names = playerNames(players);
    const final = standings(resolve(t.bracket));
    const editable = canEdit(account) && !t.locked;
    const options: BracketViewOptions = {
      names,
      onPick: editable ? pick : undefined,
      onUndo: editable ? undo : undefined,
      canUndo: (view) => canUndo(t.bracket, view.match.id),
    };
    // The last game was just played: the screen was following the games to the
    // final, on the right. Draw the whole bracket again from the left edge, as a
    // finished one opens, rather than leave the final alone above a tall gap.
    const justOver = final !== undefined && wasOver === false;
    wasOver = final !== undefined;
    if (justOver) bracketAt = 0;
    // New results change just their matches; a bracket of a new shape is drawn again.
    const kept = !justOver && shown?.area.parentNode === el && updateBracket(shown.bracket, t, options);
    const fresh = kept ? undefined : drawBracket(t, options);
    if (fresh) shown = fresh;
    // Only the parts that changed are swapped, so the page doesn't move.
    patchChildren(
      el,
      parts.header(t),
      final && standingsCard(final, names),
      final && parts.lockPanel(t),
      !final && editable && h('p', { class: 'muted' }, "When a game finishes, tap the winner's name."),
      !final && editable && tools(t),
      shown!.area,
      editable && parts.moreOptions,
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
