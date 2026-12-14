import type { Page, PageFactory } from '../app';
import { isKiller } from '../tournament';
import { h } from '../ui/dom';
import { killerPage } from './killer';
import { bracketPage } from './tournament';

/** A tournament's page: a bracket, or a game of Killer, once it's known which. */
export const tournamentPage: PageFactory = (ctx, params) => {
  const el = h('div');
  let shown: { factory: PageFactory; page: Page } | undefined;
  const stop = ctx.store.watchTournament(params.id, (t) => {
    const factory = t && isKiller(t) ? killerPage : bracketPage;
    if (shown?.factory === factory) return;
    shown?.page.dispose?.();
    const page = factory(ctx, params);
    if (shown) shown.page.el.replaceWith(page.el);
    else el.append(page.el);
    shown = { factory, page };
  });
  return {
    el,
    dispose: () => {
      stop();
      shown?.page.dispose?.();
    },
  };
};
