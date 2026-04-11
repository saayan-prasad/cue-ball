import { APP_NAME } from './config';
import { homePage } from './pages/home';
import { notFoundPage } from './pages/notFound';
import { playersPage } from './pages/players';
import { parseRoute, type Route, type RouteName } from './router';
import type { Store } from './store/store';
import { h, replaceChildren } from './ui/dom';

export interface AppContext {
  store: Store;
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
    link('#/', 'Tournaments', route.name === 'home'),
    link('#/players', 'Players', route.name === 'players'),
  );
}
