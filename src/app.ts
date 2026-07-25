import type { Accounts } from './account';
import type { Backend, Pub } from './backend';
import { APP_NAME } from './config';
import { accountPage, pubAccountPage } from './pages/account';
import { displayPage } from './pages/display';
import { homePage } from './pages/home';
import { landingPage } from './pages/landing';
import { newPubPage } from './pages/newPub';
import { newTournamentPage } from './pages/newTournament';
import { notFoundPage } from './pages/notFound';
import { playersPage } from './pages/players';
import { reportsPage } from './pages/reports';
import { tournamentPage } from './pages/tournament';
import { lastPub, pubHref, rememberPub } from './paths';
import { isPubRoute, parseRoute, type PubRouteName, type Route, type TopRouteName } from './router';
import type { Store } from './store/store';
import { h, replaceChildren } from './ui/dom';
import { reportDialog } from './ui/reportDialog';

/** What a pub's pages work with. */
export interface AppContext {
  backend: Backend;
  pub: Pub;
  store: Store;
  accounts: Accounts;
}

export interface Page {
  el: HTMLElement;
  /** Stops anything the page started, such as watching the store. */
  dispose?: () => void;
}

export type PageFactory = (ctx: AppContext, params: Record<string, string>) => Page;
/** Pages outside any pub. */
export type TopPageFactory = (backend: Backend, params: Record<string, string>) => Page;

const pubPages: Record<PubRouteName, PageFactory> = {
  home: homePage,
  players: playersPage,
  pubAccount: pubAccountPage,
  newTournament: newTournamentPage,
  tournament: tournamentPage,
  display: displayPage,
};

const topPages: Record<TopRouteName, TopPageFactory> = {
  landing: landingPage,
  choose: landingPage,
  account: accountPage,
  newPub: newPubPage,
  reports: reportsPage,
  notFound: notFoundPage,
};

export function startApp(root: HTMLElement, backend: Backend): void {
  const brand = h('a', { class: 'brand', href: '#/' }, APP_NAME);
  const nav = h('nav', { class: 'nav' });
  const main = h('main', { class: 'page' });
  const footer = h(
    'footer',
    { class: 'footer' },
    h(
      'button',
      {
        class: 'link',
        onclick: () => reportDialog(backend.reports, { pub: parseRoute(location.hash).params.pub ?? '', page: location.hash }),
      },
      'Report a problem',
    ),
  );
  root.append(h('header', { class: 'topbar' }, brand, nav), main, footer);

  // Each pub is looked up once, and its context kept while the app is open.
  const contexts = new Map<string, Promise<AppContext | undefined>>();
  const contextFor = (code: string) => {
    let found = contexts.get(code);
    if (!found) {
      found = backend.findPub(code).then((pub) =>
        pub ? { backend, pub, store: backend.store(pub), accounts: backend.accountsFor(pub) } : undefined,
      );
      // A failed lookup (no connection, say) is tried again next time.
      found.catch(() => contexts.delete(code));
      contexts.set(code, found);
    }
    return found;
  };

  // The owner sees how many reports are waiting.
  let openReports = 0;
  let navArgs: [Route, Accounts, string | undefined] | undefined;
  const drawNav = (route: Route, accounts: Accounts, pub: string | undefined) => {
    navArgs = [route, accounts, pub];
    renderNav(nav, route, accounts, pub, openReports);
  };
  let stopReports: (() => void) | undefined;
  const watchReports = () => {
    const owner = backend.accounts.current().role === 'owner';
    if (owner && !stopReports) {
      stopReports = backend.reports.watch((all) => {
        openReports = all.filter((r) => !r.done).length;
        if (navArgs) renderNav(nav, ...navArgs, openReports);
      });
    } else if (!owner && stopReports) {
      stopReports();
      stopReports = undefined;
      openReports = 0;
    }
  };
  backend.accounts.watch(watchReports);

  let current: Page | undefined;
  let showing = 0;
  let stopWatching = () => {};

  const render = (page: Page) => {
    current?.dispose?.();
    current = page;
    replaceChildren(main, page.el);
    window.scrollTo(0, 0);
  };

  const show = async () => {
    const route = parseRoute(location.hash);
    const turn = ++showing;
    document.body.classList.toggle('big-screen', route.name === 'display');

    // The plain address goes straight to the pub this phone last opened.
    const remembered = lastPub();
    if (route.name === 'landing' && remembered) {
      location.replace(pubHref(remembered));
      return;
    }

    if (!isPubRoute(route.name)) {
      brand.setAttribute('href', '#/');
      drawNav(route, backend.accounts, undefined);
      watchRole(backend.accounts);
      render(topPages[route.name](backend, route.params));
      return;
    }

    const code = route.params.pub;
    let ctx: AppContext | undefined;
    try {
      if (!contexts.has(code)) render({ el: h('p', { class: 'muted' }, 'Opening the pub…') });
      ctx = await contextFor(code);
    } catch (error) {
      console.error(error);
      if (turn === showing) render({ el: h('p', { class: 'error' }, 'Couldn’t open the pub. Check the internet connection and reload.') });
      return;
    }
    if (turn !== showing) return; // someone moved on meanwhile
    if (!ctx) {
      // An old link or a mistyped code: ask again, rather than open an empty pub.
      if (remembered === code) rememberPub(null);
      drawNav(route, backend.accounts, undefined);
      render(landingPage(backend, { missing: code }));
      return;
    }
    rememberPub(code);
    brand.setAttribute('href', pubHref(code));
    drawNav(route, ctx.accounts, code);
    watchRole(ctx.accounts);
    render(pubPages[route.name](ctx, route.params));
  };

  // Signing in or out changes what every page offers, so draw it again.
  let watched: Accounts | undefined;
  const watchRole = (accounts: Accounts) => {
    if (accounts === watched) return;
    stopWatching();
    watched = accounts;
    let role = accounts.current().role;
    stopWatching = accounts.watch((account) => {
      if (account.role === role) return;
      role = account.role;
      void show();
    });
  };

  window.addEventListener('hashchange', () => void show());
  void show();
}

function renderNav(nav: HTMLElement, route: Route, accounts: Accounts, pub: string | undefined, openReports: number): void {
  const link = (href: string, label: string, active: boolean) =>
    h('a', { href, class: active ? 'active' : null }, label);
  const role = accounts.current().role;
  const signInLabel = role === 'owner' ? 'Owner' : role === 'pub' ? 'Pub' : 'Sign in';
  replaceChildren(
    nav,
    pub && [
      link(pubHref(pub), 'Tournaments', !['players', 'pubAccount'].includes(route.name)),
      link(pubHref(pub, 'players'), 'Players', route.name === 'players'),
    ],
    role === 'owner' && link('#/reports', openReports ? `Reports (${openReports})` : 'Reports', route.name === 'reports'),
    accounts.signIn &&
      (pub
        ? link(pubHref(pub, 'account'), signInLabel, route.name === 'pubAccount')
        : link('#/account', signInLabel, route.name === 'account')),
  );
}
