import type { TopPageFactory } from '../app';
import { CODE_TAKEN } from '../backend';
import type { Report } from '../reports';
import type { LeagueRequest } from '../requests';
import { leagueHref } from '../paths';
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
        r.page.startsWith('#/') && [' · ', h('a', { class: 'button link', href: r.page }, 'Open the page')],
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

  const { requests } = backend;
  const when = (at: number) => new Date(at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  /** Creates the league asked for, and marks the request dealt with. */
  const approve = async (r: LeagueRequest) => {
    const ok = await confirmDialog({
      title: `Create ${r.code}?`,
      message: `This creates the league “${r.code}”${r.venue ? ` at ${r.venue}` : ''}. Then let ${r.who} know, at ${r.contact}.`,
      confirm: 'Create the league',
    });
    if (!ok) return;
    try {
      await backend.createLeague(r.code, r.venue);
    } catch (e) {
      if ((e as Error).message !== CODE_TAKEN) return toast((e as Error).message);
      const go = await confirmDialog({
        title: `${r.code} is taken`,
        message: 'There’s already a league with that code. Mark the request dealt with anyway? You can create one with another code from the account page.',
        confirm: 'Mark it dealt with',
      });
      if (!go) return;
    }
    await act(() => requests.setDone(r.id, true));
    toast(`Done. Tell ${r.who} their league code is ${r.code}.`);
  };

  const requestItem = (r: LeagueRequest) =>
    h(
      'li',
      { class: `card report${r.done ? ' done' : ''}` },
      h('p', { class: 'muted small' }, when(r.createdAt), ` · from ${r.who}, ${r.contact}`),
      h('p', null, h('strong', null, r.name), ` (${r.code})`, r.venue && `, at ${r.venue}`),
      r.message && h('p', { class: 'report-text' }, r.message),
      h(
        'div',
        { class: 'row' },
        r.done
          ? h('a', { class: 'button', href: leagueHref(r.code) }, 'Open the league')
          : h('button', { class: 'primary', onclick: () => approve(r) }, 'Approve'),
        h('button', { onclick: () => act(() => requests.setDone(r.id, !r.done)) }, r.done ? 'Not dealt with yet' : 'Dealt with'),
        h(
          'button',
          {
            class: 'link',
            onclick: async () => {
              const ok = await confirmDialog({ title: 'Delete this request?', message: 'It can’t be brought back.', confirm: 'Delete', danger: true });
              if (ok) await act(() => requests.remove(r.id));
            },
          },
          'Delete',
        ),
      ),
    );

  let allReports: Report[] = [];
  let allRequests: LeagueRequest[] = [];
  const draw = () => {
    const open = allReports.filter((r) => !r.done);
    const done = allReports.filter((r) => r.done);
    const asking = allRequests.filter((r) => !r.done);
    const answered = allRequests.filter((r) => r.done);
    replaceChildren(
      el,
      h('h1', null, 'Reports'),
      h('h2', null, 'League requests'),
      asking.length === 0 && h('p', { class: 'muted' }, 'No requests waiting.'),
      asking.length > 0 && h('ul', { class: 'report-list' }, asking.map(requestItem)),
      h('h2', null, 'Problems'),
      allReports.length === 0 && h('p', { class: 'muted' }, 'Nobody has reported a problem yet.'),
      open.length > 0 && h('ul', { class: 'report-list' }, open.map(item)),
      (done.length > 0 || answered.length > 0) && [
        h('h2', null, 'Dealt with'),
        h('ul', { class: 'report-list' }, answered.map(requestItem), done.map(item)),
      ],
    );
  };
  const stopReports = reports.watch((all) => {
    allReports = all;
    draw();
  });
  const stopRequests = requests.watch((all) => {
    allRequests = all;
    draw();
  });
  return {
    el,
    dispose: () => {
      stopReports();
      stopRequests();
    },
  };
};
