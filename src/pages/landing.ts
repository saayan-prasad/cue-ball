import { EXAMPLE_CODE } from '../example';
import type { TopPageFactory } from '../app';
import { cleanCode, isCode } from '../backend';
import { goToLeague } from '../paths';
import { h } from '../ui/dom';

/** Asks for a league's code and opens that league. There is no list of leagues. */
export const landingPage: TopPageFactory = (backend, { missing }) => {
  const input = h('input', {
    type: 'text',
    value: missing ?? '',
    placeholder: 'e.g. noiret_pool',
    autocomplete: 'off',
    autocapitalize: 'none',
    spellcheck: false,
    'aria-label': 'League code',
    required: true,
  });
  const error = h('p', { class: 'error', role: 'alert' }, missing ? noSuchLeague : '');
  const button = h('button', { type: 'submit', class: 'primary' }, 'Open');

  const submit = async (event: Event) => {
    event.preventDefault();
    const code = cleanCode(input.value);
    error.textContent = '';
    if (!isCode(code)) {
      error.textContent = 'A league code is 3 to 30 letters, numbers or underscores, like noiret_pool.';
      return;
    }
    button.disabled = true;
    try {
      if (await backend.findLeague(code)) goToLeague(code);
      else error.textContent = noSuchLeague;
    } catch {
      error.textContent = 'Couldn’t check the code. Check the internet connection and try again.';
    } finally {
      button.disabled = false;
    }
  };

  return {
    el: h(
      'section',
      { class: 'landing' },
      h('h1', null, 'Enter your league code'),
      h('p', { class: 'muted' }, 'It’s on the screen where you play, or ask whoever runs your league.'),
      h('form', { class: 'row', onsubmit: submit }, input, button),
      error,
      h('p', { class: 'muted' }, 'Just looking? ', h('a', { href: `#/g/${EXAMPLE_CODE}` }, 'Explore the example league'), '.'),
      backend.accounts.current().role === 'owner' &&
        h(
          'p',
          null,
          h('a', { href: missing ? `#/new-league/${encodeURIComponent(missing)}` : '#/new-league' }, missing ? `Create a league with the code ${missing}` : 'Create a new league'),
        ),
    ),
  };
};

const noSuchLeague = 'There’s no league with that code. Check it with whoever runs your league.';
