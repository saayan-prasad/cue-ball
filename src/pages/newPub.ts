import type { TopPageFactory } from '../app';
import { cleanCode, codeProblem } from '../backend';
import { goToPub } from '../paths';
import { h } from '../ui/dom';

/** Only the owner can start a pub: its code is how its players find it. */
export const newPubPage: TopPageFactory = (backend, { code: suggested }) => {
  if (backend.accounts.current().role !== 'owner') {
    return {
      el: h(
        'section',
        { class: 'landing' },
        h('h1', null, 'New pub'),
        h('p', null, 'Only the owner can create pubs.'),
        backend.accounts.signIn && h('a', { class: 'button primary', href: '#/account' }, 'Sign in'),
      ),
    };
  }
  const code = h('input', { type: 'text', value: suggested ?? '', placeholder: 'e.g. noiret_pool', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, required: true });
  const venue = h('input', { type: 'text', placeholder: 'e.g. Noiret Pool and Darts', autocomplete: 'off', maxlength: 60 });
  const error = h('p', { class: 'error', role: 'alert' });
  const button = h('button', { type: 'submit', class: 'primary' }, 'Create the pub');

  const submit = async (event: Event) => {
    event.preventDefault();
    const clean = cleanCode(code.value);
    error.textContent = codeProblem(clean) ?? '';
    if (error.textContent) return;
    button.disabled = true;
    try {
      await backend.createPub(clean, venue.value.trim());
      goToPub(clean);
    } catch (e) {
      error.textContent = (e as Error).message;
    } finally {
      button.disabled = false;
    }
  };

  return {
    el: h(
      'section',
      { class: 'landing' },
      h('h1', null, 'New pub'),
      h(
        'form',
        { class: 'stack', onsubmit: submit },
        h('label', { class: 'field' }, h('span', null, 'Code'), code),
        h('p', { class: 'muted small' }, 'What players type to find the pub. It can’t be changed later, so keep it simple.'),
        h('label', { class: 'field' }, h('span', null, 'Pub name'), venue),
        h('p', { class: 'muted small' }, 'Shown on the pub’s page. This one can be changed later.'),
        h('div', { class: 'row' }, button),
        error,
      ),
    ),
  };
};
