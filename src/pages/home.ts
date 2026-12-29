import { forgetLeague, leagueHref } from '../paths';
import { navigate } from '../router';
import { cleanCode } from '../backend';
import { keptUntil } from '../deletedLeagues';
import { canEdit } from '../account';
import type { PageFactory } from '../app';
import { backupFileName, makeBackup, parseBackup, restoreBackup, restoreClashes, type Backup } from '../backup';
import { champion, resolve } from '../bracket/resolve';
import { playerNames, type Player } from '../players';
import { killerState } from '../killer';
import { everyone, isKiller, namedForItsDay, type Tournament } from '../tournament';
import { confirmDialog, promptDialog } from '../ui/dialog';
import { newTournament } from './newTournament';
import { chooseTutorial } from '../tour/choose';
import { h, replaceChildren } from '../ui/dom';
import { toast } from '../ui/toast';
import { canRestore, expired, isDeleted, restore, RESTORE_WINDOW } from '../trash';

export const homePage: PageFactory = ({ backend, store, accounts, league }) => {
  const list = h('div');
  const venue = h('p', { class: 'muted venue' });
  let tournaments: Tournament[] = [];
  let players: Player[] = [];

  const item = (t: Tournament) => {
    const winner = isKiller(t) ? killerState(t).winner : champion(resolve(t.bracket));
    const winnerName = winner && playerNames(players).get(winner);
    // The name already says the day, so then the time it started tells same-day ones apart.
    const started = new Date(t.createdAt);
    const date = namedForItsDay(t)
      ? `started ${started.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}`
      : started.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    return h(
      'li',
      null,
      h(
        'a',
        { class: 'card tournament-link', href: leagueHref(league.code, `t/${t.id}`) },
        h('strong', null, t.name),
        isKiller(t) && !t.name.includes('Killer') && h('span', { class: 'badge' }, 'Killer'),
        h('span', { class: 'muted' }, `${date} · ${everyone(t).length} players`),
        h('span', { class: 'spacer' }),
        winnerName ? h('span', null, `🏆 ${winnerName}`) : null,
        t.locked ? h('span', { class: 'muted', title: 'Locked' }, '🔒') : null,
      ),
    );
  };

  const deletedItem = (t: Tournament) => {
    const left = Math.max(1, Math.round((t.deletedAt! + RESTORE_WINDOW - Date.now()) / 3_600_000));
    return h(
      'li',
      { class: 'card tournament-link deleted' },
      h('strong', null, t.name),
      h('span', { class: 'muted' }, `${left} ${left === 1 ? 'hour' : 'hours'} left`),
      h('span', { class: 'spacer' }),
      h(
        'button',
        {
          onclick: async () => {
            try {
              await store.updateTournament(t.id, (latest) => restore(latest));
              toast(`${t.name} is back.`);
            } catch (e) {
              toast((e as Error).message);
            }
          },
        },
        'Bring back',
      ),
    );
  };

  const render = () => {
    const all = [...tournaments].sort((a, b) => b.createdAt - a.createdAt);
    const newest = all.filter((t) => !isDeleted(t));
    const current = newest.filter((t) => !t.locked);
    const past = newest.filter((t) => t.locked);
    const deleted = all.filter((t) => canRestore(t));
    replaceChildren(
      list,
      newest.length === 0 && h('p', { class: 'muted' }, 'No tournaments yet.'),
      current.length > 0 && [h('h2', null, 'In progress'), h('ul', { class: 'tournament-list' }, current.map(item))],
      past.length > 0 && [h('h2', null, 'Finished'), h('ul', { class: 'tournament-list' }, past.map(item))],
      deleted.length > 0 &&
        canEdit(accounts.current()) && [
          h('h2', null, 'Recently deleted'),
          h('p', { class: 'muted small' }, 'Deleted tournaments can be brought back for 2 days.'),
          h('ul', { class: 'tournament-list' }, deleted.map(deletedItem)),
        ],
    );
  };

  const download = async () => {
    const backup = makeBackup(await store.players(), await store.tournaments());
    const name = backupFileName(league.code);
    const ok = await confirmDialog({
      title: 'Download a backup?',
      message:
        `This saves all ${backup.players.length} players and ${backup.tournaments.length} tournaments ` +
        `to a file called ${name}. Keep it somewhere safe: anyone with the file can see every result.`,
      confirm: 'Download',
    });
    if (!ok) return;
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' }));
    const link = h('a', { href: url, download: name });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Only the owner can restore: a backup can replace results and add finished tournaments.
  const restoring = h('p', { class: 'restoring', role: 'status' });
  const restoreButton = h('button', { onclick: () => fileInput.click() }, 'Restore from a backup');
  const runRestore = async (backup: Backup) => {
    let at = '';
    restoreButton.disabled = true;
    restoreButton.textContent = 'Restoring…';
    try {
      await restoreBackup(store, backup, true, (done, total) => {
        at = `${done} of ${total}`;
        restoring.textContent = `Restoring… ${at} saved. Keep this page open.`;
      });
      restoring.textContent = `Done: ${backup.players.length} players and ${backup.tournaments.length} tournaments restored.`;
      toast('Backup restored.');
    } catch (e) {
      restoring.textContent = `It stopped with ${at} saved. ${(e as Error).message} You can restore the same file again to finish.`;
    } finally {
      restoreButton.disabled = false;
      restoreButton.textContent = 'Restore from a backup';
    }
  };

  /** The league isn't empty: says what could go wrong, and takes typing its code to go on. */
  const warnAboutRestoring = async (backup: Backup, when: string, existing: Tournament[]): Promise<boolean> => {
    const { replaced, doubled } = restoreClashes(backup, await store.players(), existing);
    const some = (names: string[]) => names.slice(0, 5).join('; ') + (names.length > 5 ? `; and ${names.length - 5} more` : '');
    const typed = await promptDialog({
      title: '⚠️ This can go terribly wrong',
      message: h(
        'div',
        { class: 'restore-warning' },
        h('p', null, h('strong', null, `${league.code} already has ${existing.length} ${existing.length === 1 ? 'tournament' : 'tournaments'}. Restoring can’t be undone.`)),
        h(
          'ul',
          null,
          replaced.length > 0 &&
            h('li', null, h('strong', null, `${replaced.length} will be overwritten`), `, losing anything that happened since the backup was saved (${when}): ${some(replaced.map((t) => t.name))}.`),
          doubled.length > 0 &&
            h('li', null, h('strong', null, `${doubled.length} ${doubled.length === 1 ? 'player' : 'players'} will be there twice`), `, with separate ratings: ${some(doubled)}.`),
          h('li', null, `It adds or replaces ${backup.players.length} players and ${backup.tournaments.length} tournaments, which can change everyone’s ratings.`),
        ),
        h('p', null, 'Cancel and use Download a backup first, so you can get back to how it is now.'),
      ),
      label: `Type ${league.code} to restore anyway`,
      confirm: 'Restore anyway',
      danger: true,
      check: (value) => (cleanCode(value) === league.code ? null : 'That isn’t this league’s code.'),
    });
    return typed !== null;
  };

  const fileInput: HTMLInputElement = h('input', {
    type: 'file',
    accept: 'application/json,.json',
    hidden: true,
    onchange: async () => {
      const file = fileInput.files?.[0];
      fileInput.value = '';
      if (!file) return;
      try {
        const backup = parseBackup(await file.text());
        const when = new Date(backup.exportedAt).toLocaleString();
        const existing = await store.tournaments();
        const ok =
          existing.length > 0
            ? await warnAboutRestoring(backup, when, existing)
            : await confirmDialog({
                title: 'Restore this backup?',
                message: `It has ${backup.players.length} players and ${backup.tournaments.length} tournaments, saved ${when}.`,
                confirm: 'Restore',
              });
        if (!ok) return;
        await runRestore(backup);
      } catch (e) {
        toast((e as Error).message);
      }
    },
  });

  const deleteLeague = async () => {
    const until = new Date(keptUntil({ deletedAt: Date.now() })).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' });
    const typed = await promptDialog({
      title: `Delete ${league.code}?`,
      message: `Nobody will be able to open it, on any phone. You can bring it back on the code page until ${until}; after that its players and tournaments are gone for good.`,
      label: `Type ${league.code} to delete it`,
      confirm: 'Delete the league',
      danger: true,
      check: (value) => (cleanCode(value) === league.code ? null : 'That isn’t this league’s code.'),
    });
    if (typed === null) return;
    try {
      await backend.deleteLeague(league.code);
      forgetLeague(league.code);
      navigate('choose');
      toast(`${league.code} is deleted. You can bring it back here until ${until}.`);
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const changeVenue = async (current: string) => {
    const name = await promptDialog({
      title: 'Where do you play?',
      label: 'Venue',
      value: current,
      confirm: 'Save',
      check: (value) => (value.trim().length > 60 ? 'Keep it to 60 characters.' : null),
    });
    if (name === null) return;
    try {
      await store.saveGroup({ venue: name.trim() });
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const stops = [
    store.watchGroup(({ venue: name }) => {
      // Only the owner sets where the group plays; it can change if they move leagues.
      const owner = accounts.current().role === 'owner';
      replaceChildren(
        venue,
        name && `at ${name}`,
        owner && h('button', { class: 'link', onclick: () => changeVenue(name) }, name ? 'Change' : 'Add where you play'),
      );
    }),
    store.watchTournaments((latest) => {
      tournaments = latest;
      render();
      // Deleted ones whose 2 days are up are removed for good.
      if (canEdit(accounts.current())) for (const t of expired(latest)) void store.deleteTournament(t.id);
    }),
    store.watchPlayers((latest) => ((players = latest), render())),
  ];
  return {
    el: h(
      'section',
      null,
      h(
        'div',
        { class: 'row' },
        h('h1', null, 'Tournaments'),
        h('span', { class: 'spacer' }),
        h('button', { class: 'link', onclick: () => chooseTutorial() }, 'Website tutorial'),
        h('a', { class: 'button link', href: '#/choose' }, 'Switch league'),
        canEdit(accounts.current()) &&
          h(
            'a',
            {
              class: 'button primary',
              href: leagueHref(league.code, 'new'),
              // The question about today's tournament comes before the page.
              onclick: (event: MouseEvent) => {
                event.preventDefault();
                void newTournament(store, league.code);
              },
            },
            'New tournament',
          ),
      ),
      venue,
      list,
      h(
        'section',
        { class: 'backup' },
        h('h2', null, 'Backup'),
        h(
          'p',
          { class: 'muted small' },
          store.online
            ? 'Download a copy of all players and tournaments, just in case.'
            : 'Everything is saved on this device only. Download a backup now and then, so nothing is lost if the phone is.',
        ),
        h(
          'div',
          { class: 'row' },
          h('button', { onclick: download }, 'Download a backup'),
          accounts.current().role === 'owner' && [restoreButton, fileInput],
        ),
        restoring,
      ),
      accounts.current().role === 'owner' &&
        h(
          'section',
          { class: 'backup' },
          h('h2', null, 'Delete this league'),
          h('p', { class: 'muted small' }, 'Only you can see this. A deleted league is kept for 90 days, in case you want it back.'),
          h('div', { class: 'row' }, h('button', { class: 'danger', onclick: () => void deleteLeague() }, 'Delete this league')),
        ),
    ),
    dispose: () => stops.forEach((stop) => stop()),
  };
};
