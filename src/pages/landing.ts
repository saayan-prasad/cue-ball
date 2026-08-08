import { runTutorial } from '../tour/run';
import { followTutorial } from '../tour/follow';
import { EXAMPLE_CODE, PRACTICE_CODE } from '../example';
import type { TopPageFactory } from '../app';
import { cleanCode, codeProblem } from '../backend';
import { goToLeague } from '../paths';
import { h } from '../ui/dom';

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
    required: true,
  });
  const error = h('p', { class: 'error', role: 'alert' }, missing ? noSuchLeague : '');
  const button = h('button', { type: 'submit', class: 'primary' }, 'Open');

  const submit = async (event: Event) => {
    event.preventDefault();
    const code = cleanCode(input.value);
    error.textContent = '';
    const problem = codeProblem(code);
    if (problem) {
      error.textContent = problem;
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
      h('p', null, 'New here? ', h('button', { class: 'link', onclick: followTutorial }, 'See how it works'), '.'),
      h('p', { class: 'muted' }, 'Just looking? ', h('a', { href: `#/g/${EXAMPLE_CODE}` }, 'Explore the example league'), '.'),
      h(
        'p',
        { class: 'muted' },
        'Thinking of running one? ',
        h('button', { class: 'link', onclick: runTutorial }, 'Take the tutorial'),
        ', or ',
        h('a', { href: `#/g/${PRACTICE_CODE}` }, 'practise in a copy of it'),
        ', where nothing is saved.',
      ),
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
