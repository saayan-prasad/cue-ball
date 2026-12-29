import { canEdit, type Account } from '../account';
import type { AppContext } from '../app';
import { ordinal, podium, type Standing } from '../bracket/standings';
import { canUnlock, finish, unlock, unlockableUntil, unlockPromise } from '../lock';
import { goToLeague, leagueHref } from '../paths';
import type { PlayerId } from '../players';
import { chooseTutorial } from '../tour/choose';
import { MAX_TOURNAMENT_NAME, renameProblem, type Tournament } from '../tournament';
import { canRestore, isDeleted, moveToTrash, restore } from '../trash';
import { confirmDialog, promptDialog } from '../ui/dialog';
import { h } from '../ui/dom';
import { qrCode, shareLink } from '../ui/share';
import { toast } from '../ui/toast';

/**
 * What the page of every kind of tournament has: its header, sharing,
 * finishing and locking, the winner's card, and deleting.
 */
export function tournamentParts({ store, league }: AppContext, id: string, account: () => Account) {
  const finishIt = async (t: Tournament) => {
    const ok = await confirmDialog({
      title: 'Finish and lock the tournament?',
      message: `Nothing can be changed once it’s locked, and the results count towards ratings. ${unlockPromise(t, account())}`,
      confirm: 'Finish and lock',
    });
    if (!ok) return;
    try {
      await store.updateTournament(id, (latest) => {
        if (latest.locked) throw new Error('This tournament is finished and locked.');
        return finish(latest);
      });
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const unlockIt = async () => {
    const ok = await confirmDialog({
      title: 'Unlock the tournament?',
      message: 'Results can be changed again. Its games stop counting towards ratings until it’s locked again.',
      confirm: 'Unlock',
    });
    if (!ok) return;
    try {
      await store.updateTournament(id, (latest) => unlock(latest, account()));
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const lockPanel = (t: Tournament) => {
    if (!t.locked) {
      if (!canEdit(account())) return null;
      return h(
        'div',
        { class: 'row tools' },
        h('button', { class: 'primary', onclick: () => finishIt(t) }, 'Finish and lock'),
        h('span', { class: 'muted' }, 'Lock it when everyone agrees the results are right.'),
      );
    }
    if (!canUnlock(t, account())) {
      return canEdit(account()) ? h('p', { class: 'muted small' }, 'Spotted a mistake? The app’s owner can unlock it.') : null;
    }
    const until = unlockableUntil(t);
    const note =
      account().role === 'owner'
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

  const rename = async () => {
    const current = (await store.tournament(id))?.name ?? '';
    const others = await store.tournaments();
    const name = await promptDialog({
      title: 'Rename this tournament',
      label: 'Name',
      value: current,
      confirm: 'Rename',
      maxLength: MAX_TOURNAMENT_NAME,
      check: (value) => renameProblem({ id }, value, others),
    });
    if (name === null || name.trim() === current) return;
    try {
      await store.updateTournament(id, (latest) => {
        if (latest.locked) throw new Error('This tournament is finished and locked.');
        return { ...latest, name: name.trim() };
      });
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


  /** Instead of the page, for a tournament that isn't there or was deleted; null when it's fine. */
  const gone = (t: Tournament | undefined): HTMLElement[] | null => {
    if (!t)
      return [
        h('h1', null, 'Tournament not found'),
        // One started in the example league is gone once the page reloads.
        ...(league.example
          ? [h('p', null, 'The example league starts again from scratch whenever the page is reloaded, so tournaments started in it don’t last.')]
          : []),
        h('a', { class: 'button', href: leagueHref(league.code) }, 'Back to the tournaments'),
      ];
    if (!isDeleted(t)) return null;
    return [
      h('a', { class: 'button back', href: leagueHref(league.code) }, h('span', { 'aria-hidden': 'true' }, '←'), 'All tournaments'),
      h('h1', null, t.name),
      h('p', null, 'This tournament has been deleted.'),
      ...(canRestore(t) && canEdit(account()) ? [h('button', { class: 'primary', onclick: undelete }, 'Bring it back')] : []),
    ];
  };

  /** The way back, the tutorial, the name, and Share and Big screen. */
  const header = (t: Tournament) => [
    h(
      'div',
      { class: 'row' },
      h('a', { class: 'button back', href: leagueHref(league.code) }, h('span', { 'aria-hidden': 'true' }, '←'), 'All tournaments'),
      h('span', { class: 'spacer' }),
      h('button', { class: 'link', onclick: () => chooseTutorial() }, 'Website tutorial'),
    ),
    h(
      'div',
      { class: 'row title-row' },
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
  ];

  // Tucked away, so it takes a deliberate tap to even see it. Made once, so it
  // stays open as the page changes.
  const moreOptions = h(
    'details',
    { class: 'more-options' },
    h('summary', null, 'More options'),
    h(
      'div',
      { class: 'row danger-zone' },
      h('button', { onclick: rename }, 'Rename'),
      h('button', { class: 'danger', onclick: remove }, 'Delete this tournament'),
    ),
  );

  return { gone, header, lockPanel, moreOptions };
}

export function standingsCard(list: Standing[], names: Map<PlayerId, string>): HTMLElement {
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
