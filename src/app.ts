import { APP_NAME } from './config';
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
    renderNav(nav, route);
    window.scrollTo(0, 0);
  };
  window.addEventListener('hashchange', show);
  show();
}

function renderNav(nav: HTMLElement, route: Route): void {
  const link = (href: string, label: string, active: boolean) =>
    h('a', { href, class: active ? 'active' : null }, label);
  replaceChildren(
    nav,
    link('#/', 'Tournaments', route.name !== 'players'),
    link('#/players', 'Players', route.name === 'players'),
  );
}
