import type { PageFactory } from '../app';
import { backupFileName, makeBackup, parseBackup, restoreBackup } from '../backup';
import { champion, resolve } from '../bracket/resolve';
import type { Player } from '../players';
import { everyone, type Tournament } from '../tournament';
import { confirmDialog } from '../ui/dialog';
import { h, replaceChildren } from '../ui/dom';
import { toast } from '../ui/toast';

export const homePage: PageFactory = ({ store }) => {
  const list = h('div');
  let tournaments: Tournament[] = [];
  let players: Player[] = [];

  const item = (t: Tournament) => {
    const winner = champion(resolve(t.bracket));
    const winnerName = winner && players.find((p) => p.id === winner)?.name;
    const date = new Date(t.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
    return h(
      'li',
      null,
      h(
        'a',
        { class: 'card tournament-link', href: `#/t/${t.id}` },
        h('strong', null, t.name),
        h('span', { class: 'muted' }, `${date} · ${everyone(t).length} players`),
        h('span', { class: 'spacer' }),
        winnerName ? h('span', null, `🏆 ${winnerName}`) : null,
        t.locked ? h('span', { class: 'muted', title: 'Locked' }, '🔒') : null,
      ),
    );
  };

  const render = () => {
    const newest = [...tournaments].sort((a, b) => b.createdAt - a.createdAt);
    const current = newest.filter((t) => !t.locked);
    const past = newest.filter((t) => t.locked);
    replaceChildren(
      list,
      newest.length === 0 && h('p', { class: 'muted' }, 'No tournaments yet.'),
      current.length > 0 && [h('h2', null, 'In progress'), h('ul', { class: 'tournament-list' }, current.map(item))],
      past.length > 0 && [h('h2', null, 'Finished'), h('ul', { class: 'tournament-list' }, past.map(item))],
    );
  };

  const download = async () => {
    const backup = makeBackup(await store.players(), await store.tournaments());
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 1)], { type: 'application/json' }));
    const link = h('a', { href: url, download: backupFileName() });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const fileInput = h('input', {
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
        const ok = await confirmDialog({
          title: 'Restore this backup?',
          message:
            `It has ${backup.players.length} players and ${backup.tournaments.length} tournaments, saved ${when}. ` +
            'Anything also in the backup is replaced by the backup’s version; everything else stays.',
          confirm: 'Restore',
        });
        if (!ok) return;
        await restoreBackup(store, backup);
        toast('Backup restored.');
      } catch (e) {
        toast((e as Error).message);
      }
    },
  });

  const stops = [
    store.watchTournaments((latest) => ((tournaments = latest), render())),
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
        h('a', { class: 'button primary', href: '#/new' }, 'New tournament'),
      ),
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
          h('button', { onclick: () => fileInput.click() }, 'Restore from a backup'),
          fileInput,
        ),
      ),
    ),
    dispose: () => stops.forEach((stop) => stop()),
  };
};
