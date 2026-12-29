import { chooseTutorial } from '../tour/choose';
import { EXAMPLE_CODE } from '../example';
import type { TopPageFactory } from '../app';
import { cleanCode, codeProblem } from '../backend';
import { keptUntil, tidyDeletedLeagues } from '../deletedLeagues';
import { toast } from '../ui/toast';
import { forgetLeague, goToLeague, leagueHref, leagueLink, recentLeagues } from '../paths';
import { isLeagueRoute, parseRoute } from '../router';
import { h, replaceChildren } from '../ui/dom';

/** Asks for a league's code and opens that league. There is no list of leagues. */
export const landingPage: TopPageFactory = (backend, { missing }) => {
  const input = h('input', {
    type: 'text',
    value: missing ?? '',
    placeholder: 'e.g. tuesday-league',
    autocomplete: 'off',
    autocapitalize: 'none',
    spellcheck: false,
    'aria-label': 'League code',
  });
  const error = h('p', { class: 'error', role: 'alert' }, missing ? noSuchLeague(missing) : '');
  const button = h('button', { type: 'submit', class: 'primary open-league' }, 'Open');

  const submit = async (event: Event) => {
    event.preventDefault();
    // A share link pasted in: open the page it leads to.
    const link = leagueLink(input.value);
    const route = link ? parseRoute(link) : undefined;
    if (link && !(route && isLeagueRoute(route.name))) {
      error.textContent = 'That link doesn’t lead to a league’s page. Check it was copied whole.';
      return;
    }
    const code = route?.params.league ?? cleanCode(input.value);
    error.textContent = '';
    if (!input.value.trim()) {
      error.textContent = 'Enter a league code, such as tuesday-league.';
      return input.focus();
    }
    const problem = codeProblem(code);
    if (problem) {
      error.textContent = `“${input.value.trim()}” can’t be a league code. ${problem}`;
      return;
    }
    button.disabled = true;
    button.textContent = 'Looking…';
    try {
      if (!(await backend.findLeague(code))) error.textContent = noSuchLeague(code);
      else if (link) location.hash = link;
      else goToLeague(code);
    } catch {
      error.textContent = 'Couldn’t check the code. Check the internet connection and try again.';
    } finally {
      button.disabled = false;
      button.textContent = 'Open';
    }
  };

  // Leagues this phone has opened before, one tap away.
  const recent = h('div', { class: 'recent-leagues' });
  const heading = h('h1');
  const drawRecent = () => {
    const codes = recentLeagues();
    heading.textContent = codes.length > 0 ? 'Or enter a league code' : 'Enter your league code';
    replaceChildren(
      recent,
      codes.length > 0 && [
        h('h2', null, 'Your leagues'),
        h(
          'ul',
          { class: 'recent-list' },
          codes.map((code) =>
            h(
              'li',
              null,
              h('a', { class: 'button', href: leagueHref(code) }, code),
              h(
                'button',
                {
                  class: 'link forget',
                  title: `Take ${code} off this list`,
                  'aria-label': `Take ${code} off this list`,
                  onclick: () => {
                    forgetLeague(code);
                    drawRecent();
                  },
                },
                '✕',
              ),
            ),
          ),
        ),
      ],
    );
  };
  drawRecent();

  // For the owner: leagues they deleted that can still be brought back.
  const deleted = h('div');
  const drawDeleted = async () => {
    const leagues = await tidyDeletedLeagues(backend);
    replaceChildren(
      deleted,
      leagues.length > 0 && [
        h('h2', null, 'Deleted leagues'),
        h('p', { class: 'muted small' }, 'Only you can see these. After the date shown, a league is gone for good.'),
        h(
          'ul',
          { class: 'tournament-list' },
          leagues.map((league) =>
            h(
              'li',
              { class: 'card tournament-link deleted' },
              h('strong', null, league.code),
              h(
                'span',
                { class: 'muted' },
                `kept until ${new Date(keptUntil(league)).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}`,
              ),
              h('span', { class: 'spacer' }),
              h(
                'button',
                {
                  onclick: async () => {
                    try {
                      await backend.restoreLeague(league.code);
                      toast(`${league.code} is back.`);
                      goToLeague(league.code);
                    } catch (e) {
                      toast((e as Error).message);
                    }
                  },
                },
                'Bring back',
              ),
            ),
          ),
        ),
      ],
    );
  };
  if (backend.accounts.current().role === 'owner') drawDeleted().catch(console.error);

  return {
    el: h(
      'section',
      { class: 'landing' },
      recent,
      heading,
      h('p', { class: 'muted' }, 'It’s on the screen where you play, or ask whoever runs your league.'),
      h('form', { class: 'row', onsubmit: submit }, input, button),
      error,
      // Everything else, as a stack of equal buttons, each saying what it's for.
      h(
        'div',
        { class: 'choices' },
        choice(h('button', { onclick: () => chooseTutorial() }), 'Website tutorial', 'New here? A quick tour of how it works.'),
        choice(h('a', { href: `#/g/${EXAMPLE_CODE}` }), 'Explore the example league', 'Just looking? Try anything: nothing is saved.'),
        choice(h('a', { class: 'request-league', href: '#/request' }), 'Request a league code', 'Want to run a league of your own?'),
        backend.accounts.current().role === 'owner' &&
          choice(
            h('a', { href: missing ? `#/new-league/${encodeURIComponent(missing)}` : '#/new-league' }),
            missing ? `Create a league with the code ${missing}` : 'Create a new league',
            'Only you see this.',
          ),
      ),
      deleted,
    ),
  };
};

/** One of the code page's other choices: what it is, and under it, what it's for. */
function choice(el: HTMLElement, title: string, hint: string): HTMLElement {
  el.classList.add('button', 'choice');
  el.append(h('span', { class: 'choice-title' }, title), h('span', { class: 'choice-hint' }, hint));
  return el;
}

/** Names the code as it was read, so trying another one visibly changes the message. */
const noSuchLeague = (code: string) => `There’s no league called ${code}. Check the code with whoever runs your league.`;
