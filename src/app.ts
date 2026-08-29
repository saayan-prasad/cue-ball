import { chooseTheme, MODES, setMode, themeChoice, themeLabel, type Mode } from './ui/theme';
import type { Accounts } from './account';
import type { Backend, League } from './backend';
import { APP_NAME } from './config';
import { accountPage, leagueAccountPage } from './pages/account';
import { displayPage } from './pages/display';
import { homePage } from './pages/home';
import { landingPage } from './pages/landing';
import { newLeaguePage } from './pages/newLeague';
import { newTournamentPage } from './pages/newTournament';
import { notFoundPage } from './pages/notFound';
import { playersPage } from './pages/players';
import { reportsPage } from './pages/reports';
import { requestLeaguePage } from './pages/requestLeague';
import { tournamentPage } from './pages/tournament';
import { lastLeague, leagueHref, rememberLeague } from './paths';
import { isLeagueRoute, parseRoute, type LeagueRouteName, type Route, type TopRouteName } from './router';
import type { Store } from './store/store';
import { h, replaceChildren } from './ui/dom';
import { reportDialog } from './ui/reportDialog';

/** What a league's pages work with. */
export interface AppContext {
  backend: Backend;
  league: League;
  store: Store;
  accounts: Accounts;
}

export interface Page {
  el: HTMLElement;
  /** Stops anything the page started, such as watching the store. */
  dispose?: () => void;
}

export type PageFactory = (ctx: AppContext, params: Record<string, string>) => Page;
/** Pages outside any league. */
export type TopPageFactory = (backend: Backend, params: Record<string, string>) => Page;

const leaguePages: Record<LeagueRouteName, PageFactory> = {
  home: homePage,
  players: playersPage,
  leagueAccount: leagueAccountPage,
  newTournament: newTournamentPage,
  tournament: tournamentPage,
  display: displayPage,
};

const topPages: Record<TopRouteName, TopPageFactory> = {
  landing: landingPage,
  choose: landingPage,
  account: accountPage,
  newLeague: newLeaguePage,
  reports: reportsPage,
  requestLeague: requestLeaguePage,
  notFound: notFoundPage,
};

export function startApp(root: HTMLElement, backend: Backend): void {
  // The code page: the league's own tournaments are under its Tournaments tab.
  const brand = h('a', { class: 'brand', href: '#/choose' }, APP_NAME);
  const nav = h('nav', { class: 'nav' });
  const main = h('main', { class: 'page' });
  const footer = h(
    'footer',
    { class: 'footer' },
    h(
      'button',
      {
        onclick: () => reportDialog(backend.reports, { league: parseRoute(location.hash).params.league ?? '', page: location.hash }),
      },
      'Report a problem',
    ),
    themeSwitch(),
  );
  root.append(h('header', { class: 'topbar' }, brand, nav), main, footer);

  // Each league is looked up once, and its context kept while the app is open.
  const contexts = new Map<string, Promise<AppContext | undefined>>();
  const contextFor = (code: string) => {
    let found = contexts.get(code);
    if (!found) {
      found = backend.findLeague(code).then((league) =>
        league ? { backend, league, store: backend.store(league), accounts: backend.accountsFor(league) } : undefined,
      );
      // A failed lookup (no connection, say) is tried again next time.
      found.catch(() => contexts.delete(code));
      contexts.set(code, found);
    }
    return found;
  };

  // The owner sees how many reports are waiting.
  let openReports = 0;
  // The tournament last opened gets a tab of its own, one at a time.
  let tab: Tab | undefined;
  let stopTab = () => {};
  let navArgs: [Route, Accounts, string | undefined] | undefined;
  const redrawNav = () => {
    if (navArgs) renderNav(nav, ...navArgs, openReports, tab);
  };
  const drawNav = (route: Route, accounts: Accounts, league: string | undefined) => {
    navArgs = [route, accounts, league];
    redrawNav();
  };
  const closeTab = () => {
    stopTab();
    stopTab = () => {};
    tab = undefined;
  };
  const openTab = (ctx: AppContext, id: string) => {
    if (tab?.league === ctx.league.code && tab.id === id) return;
    closeTab();
    const opened: Tab = { league: ctx.league.code, id, name: '' };
    tab = opened;
    stopTab = ctx.store.watchTournament(id, (t) => {
      if (tab !== opened) return;
      // A deleted tournament's tab closes.
      if (!t || t.deletedAt !== undefined) tab = undefined;
      else opened.name = t.name;
      redrawNav();
    });
  };
  let stopReports: (() => void) | undefined;
  const watchReports = () => {
    const owner = backend.accounts.current().role === 'owner';
    if (owner && !stopReports) {
      // The count is problems and league requests still to deal with.
      let problems = 0;
      let requests = 0;
      const count = () => {
        openReports = problems + requests;
        redrawNav();
      };
      const stopProblems = backend.reports.watch((all) => {
        problems = all.filter((r) => !r.done).length;
        count();
      });
      const stopRequests = backend.requests.watch((all) => {
        requests = all.filter((r) => !r.done).length;
        count();
      });
      stopReports = () => {
        stopProblems();
        stopRequests();
      };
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

    // The plain address goes straight to the league this phone last opened.
    const remembered = lastLeague();
    if (route.name === 'landing' && remembered) {
      location.replace(leagueHref(remembered));
      return;
    }

    if (!isLeagueRoute(route.name)) {
      // Pages such as Reports keep the tabs of the league this phone last opened.
      const last = lastLeague() ?? undefined;
      brand.setAttribute('href', last ? leagueHref(last) : '#/');
      drawNav(route, backend.accounts, last);
      watchRole(backend.accounts);
      render(topPages[route.name](backend, route.params));
      return;
    }

    const code = route.params.league;
    let ctx: AppContext | undefined;
    try {
      if (!contexts.has(code)) render({ el: h('p', { class: 'muted' }, 'Opening the league…') });
      ctx = await contextFor(code);
    } catch (error) {
      console.error(error);
      if (turn === showing) render({ el: h('p', { class: 'error' }, 'Couldn’t open the league. Check the internet connection and reload.') });
      return;
    }
    if (turn !== showing) return; // someone moved on meanwhile
    if (!ctx) {
      // An old link or a mistyped code: ask again, rather than open an empty league.
      if (remembered === code) rememberLeague(null);
      drawNav(route, backend.accounts, undefined);
      render(landingPage(backend, { missing: code }));
      return;
    }
    if (tab && tab.league !== code) closeTab();
    if (route.name === 'tournament' || route.name === 'display') openTab(ctx, route.params.id);
    // Looking at the example or practising shouldn't replace the phone's own league.
    if (!ctx.league.example && !ctx.league.practice) rememberLeague(code);
    brand.setAttribute('href', leagueHref(code));
    drawNav(route, ctx.accounts, code);
    watchRole(ctx.accounts);
    const page = leaguePages[route.name](ctx, route.params);
    if (ctx.league.example && route.name !== 'display') page.el.prepend(exampleNotice());
    if (ctx.league.practice && route.name !== 'display') page.el.prepend(practiceNotice());
    render(page);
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

function exampleNotice(): HTMLElement {
  return h(
    'p',
    { class: 'example-notice' },
    'This is an example league with made-up players. Look around: nothing here can be changed. ',
    h('a', { href: '#/choose' }, 'Enter your own league code'),
  );
}

interface Tab {
  league: string;
  id: string;
  name: string;
}

function practiceNotice(): HTMLElement {
  return h(
    'p',
    { class: 'example-notice' },
    'This is a practice league: try anything you like. Nothing is saved, and reloading the page starts it again. ',
    h('a', { href: '#/choose' }, 'Enter your own league code'),
  );
}

/** At the bottom of every page: the theme's colours, and light, dark or automatic. */
function themeSwitch(): HTMLElement[] {
  const button = h('button', null, themeLabel());
  button.addEventListener('click', async () => {
    await chooseTheme();
    button.textContent = themeLabel();
  });
  const names: Record<Mode, string> = { light: 'Light', dark: 'Dark', automatic: 'Auto' };
  const modes = MODES.map((mode) =>
    h('button', { type: 'button', title: mode === 'automatic' ? 'Follow this phone’s light or dark setting' : undefined }, names[mode]),
  );
  const mark = () =>
    modes.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === themeChoice().mode)));
  modes.forEach((b, i) =>
    b.addEventListener('click', () => {
      setMode(MODES[i]);
      mark();
    }),
  );
  mark();
  return [button, h('div', { class: 'segmented', role: 'group', 'aria-label': 'Light or dark' }, modes)];
}

function renderNav(
  nav: HTMLElement,
  route: Route,
  accounts: Accounts,
  league: string | undefined,
  openReports: number,
  tab: Tab | undefined,
): void {
  const link = (href: string, label: string, active: boolean) =>
    h('a', { href, class: active ? 'active' : null }, label);
  const role = accounts.current().role;
  const signInLabel = role === 'owner' ? 'Owner' : role === 'keyholder' ? 'League' : 'Sign in';
  replaceChildren(
    nav,
    league && [
      link(leagueHref(league), 'Tournaments', ['home', 'newTournament'].includes(route.name)),
      link(leagueHref(league, 'players'), 'Players', route.name === 'players'),
      tab?.league === league &&
        h(
          'a',
          { href: leagueHref(league, `t/${tab.id}`), class: `tab${route.name === 'tournament' ? ' active' : ''}`, title: tab.name },
          tab.name || 'Tournament',
        ),
    ],
    role === 'owner' && link('#/reports', openReports ? `Reports (${openReports})` : 'Reports', route.name === 'reports'),
    // Signing in is only offered where someone besides the owner can: in a
    // league with a league key. The owner signs in at #/account, which
    // nothing links to until they're signed in.
    accounts.signIn &&
      (role !== 'viewer' || (isLeagueRoute(route.name) && accounts.signIn.withLeagueKey)) &&
      (isLeagueRoute(route.name) && league
        ? link(leagueHref(league, 'account'), signInLabel, route.name === 'leagueAccount')
        : link('#/account', signInLabel, route.name === 'account')),
  );
}
