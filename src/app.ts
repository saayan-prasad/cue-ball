import { APP_NAME } from './config';
import { accountPage } from './pages/account';
import { displayPage } from './pages/display';
import { homePage } from './pages/home';
import { newTournamentPage } from './pages/newTournament';
import { notFoundPage } from './pages/notFound';
import { playersPage } from './pages/players';
import { tournamentPage } from './pages/tournament';
import { parseRoute, type Route, type RouteName } from './router';
import type { Accounts } from './account';
import type { Store } from './store/store';
import { h, replaceChildren } from './ui/dom';

export interface AppContext {
  store: Store;
  accounts: Accounts;
}

export interface Page {
  el: HTMLElement;
  /** Stops anything the page started, such as watching the store. */
  dispose?: () => void;
}

export type PageFactory = (ctx: AppContext, params: Record<string, string>) => Page;

const pages: Record<RouteName, PageFactory> = {
  account: accountPage,
  home: homePage,
  players: playersPage,
  newTournament: newTournamentPage,
  tournament: tournamentPage,
  display: displayPage,
  notFound: notFoundPage,
};

export function startApp(root: HTMLElement, ctx: AppContext): void {
  const nav = h('nav', { class: 'nav' });
  const main = h('main', { class: 'page' });
  root.append(
    h('header', { class: 'topbar' }, h('a', { class: 'brand', href: '#/' }, APP_NAME), nav),
    main,
  );

  let current: Page | undefined;
  const show = () => {
    const route = parseRoute(location.hash);
    current?.dispose?.();
    current = pages[route.name](ctx, route.params);
    replaceChildren(main, current.el);
    // The big-screen view fills the whole window, without the top bar.
    document.body.classList.toggle('big-screen', route.name === 'display');
    renderNav(nav, route, ctx.accounts);
    window.scrollTo(0, 0);
  };
  window.addEventListener('hashchange', show);
  show();
  // Signing in or out changes what every page offers, so draw it again.
  let role = ctx.accounts.current().role;
  ctx.accounts.watch((account) => {
    if (account.role === role) return;
    role = account.role;
    show();
  });
}

function renderNav(nav: HTMLElement, route: Route, accounts: Accounts): void {
  const link = (href: string, label: string, active: boolean) =>
    h('a', { href, class: active ? 'active' : null }, label);
  const role = accounts.current().role;
  replaceChildren(
    nav,
    link('#/', 'Tournaments', !['players', 'account'].includes(route.name)),
    link('#/players', 'Players', route.name === 'players'),
    accounts.signIn &&
      link('#/account', role === 'owner' ? 'Owner' : role === 'pub' ? 'Pub' : 'Sign in', route.name === 'account'),
  );
}
