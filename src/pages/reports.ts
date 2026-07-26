import type { TopPageFactory } from '../app';
import type { Report } from '../reports';
import { confirmDialog } from '../ui/dialog';
import { h, replaceChildren } from '../ui/dom';
import { toast } from '../ui/toast';

/** The owner's list of reported problems, newest first. */
export const reportsPage: TopPageFactory = (backend) => {
  const el = h('section', { class: 'reports' });
  if (backend.accounts.current().role !== 'owner') {
    replaceChildren(
      el,
      h('h1', null, 'Reports'),
      h('p', null, 'Only the owner can read reports.'),
      backend.accounts.signIn && h('a', { class: 'button primary', href: '#/account' }, 'Sign in'),
    );
    return { el };
  }
  const { reports } = backend;

  const act = async (run: () => Promise<void>) => {
    try {
      await run();
    } catch (e) {
      toast((e as Error).message);
    }
  };

  const item = (r: Report) =>
    h(
      'li',
      { class: `card report${r.done ? ' done' : ''}` },
      h(
        'p',
        { class: 'muted small' },
        new Date(r.createdAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }),
        r.league && ` · ${r.league}`,
        r.page.startsWith('#/') && [' · ', h('a', { href: r.page }, 'the page')],
        r.contact && ` · from ${r.contact}`,
      ),
      h('p', { class: 'report-text' }, r.text),
      h(
        'div',
        { class: 'row' },
        h('button', { onclick: () => act(() => reports.setDone(r.id, !r.done)) }, r.done ? 'Not dealt with yet' : 'Dealt with'),
        h(
          'button',
          {
            class: 'link',
            onclick: async () => {
              const ok = await confirmDialog({ title: 'Delete this report?', message: 'It can’t be brought back.', confirm: 'Delete', danger: true });
              if (ok) await act(() => reports.remove(r.id));
            },
          },
          'Delete',
        ),
      ),
    );

  const stop = reports.watch((all) => {
    const open = all.filter((r) => !r.done);
    const done = all.filter((r) => r.done);
    replaceChildren(
      el,
      h('h1', null, 'Reports'),
      all.length === 0 && h('p', { class: 'muted' }, 'Nobody has reported a problem yet.'),
      open.length > 0 && [h('h2', null, 'To look at'), h('ul', { class: 'report-list' }, open.map(item))],
      done.length > 0 && [h('h2', null, 'Dealt with'), h('ul', { class: 'report-list' }, done.map(item))],
    );
  });
  return { el, dispose: stop };
};
