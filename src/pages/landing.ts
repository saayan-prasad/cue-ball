import type { TopPageFactory } from '../app';
import { cleanCode, isCode } from '../backend';
import { goToPub } from '../paths';
import { h } from '../ui/dom';

/** Asks for a pub's code and opens that pub. There is no list of pubs. */
export const landingPage: TopPageFactory = (backend, { missing }) => {
  const input = h('input', {
    type: 'text',
    value: missing ?? '',
    placeholder: 'e.g. noiret_pool',
    autocomplete: 'off',
    autocapitalize: 'none',
    spellcheck: false,
    'aria-label': 'Pub code',
    required: true,
  });
  const error = h('p', { class: 'error', role: 'alert' }, missing ? noSuchPub : '');
  const button = h('button', { type: 'submit', class: 'primary' }, 'Open');

  const submit = async (event: Event) => {
    event.preventDefault();
    const code = cleanCode(input.value);
    error.textContent = '';
    if (!isCode(code)) {
      error.textContent = 'A pub code is 3 to 30 letters, numbers or underscores, like noiret_pool.';
      return;
    }
    button.disabled = true;
    try {
      if (await backend.findPub(code)) goToPub(code);
      else error.textContent = noSuchPub;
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
      h('h1', null, 'Enter your pub code'),
      h('p', { class: 'muted' }, 'Your pub’s code is on the screen at the pub, or ask whoever runs the nights.'),
      h('form', { class: 'row', onsubmit: submit }, input, button),
      error,
      backend.accounts.current().role === 'owner' &&
        h(
          'p',
          null,
          h('a', { href: missing ? `#/new-pub/${encodeURIComponent(missing)}` : '#/new-pub' }, missing ? `Create a pub with the code ${missing}` : 'Create a new pub'),
        ),
    ),
  };
};

const noSuchPub = 'There’s no pub with that code. Check it with whoever runs your pub nights.';
