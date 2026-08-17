import type { TopPageFactory } from '../app';
import { cleanCode } from '../backend';
import { DAY_FULL, LIMITS, noteSent, phoneMaySend, requestProblem } from '../requests';
import { h, replaceChildren } from '../ui/dom';

/** A form for asking the owner for a league of one's own. */
export const requestLeaguePage: TopPageFactory = (backend) => {
  const el = h('section', { class: 'landing' });
  const box = (label: string, input: HTMLElement, hint?: string) =>
    h('label', { class: 'field' }, h('span', null, label), input, hint && h('span', { class: 'muted small' }, hint));
  const text = (max: number, placeholder: string) => h('input', { type: 'text', maxlength: max, placeholder, autocomplete: 'off' });
  const name = text(LIMITS.name, 'e.g. Tuesday League');
  const code = h('input', { type: 'text', maxlength: 30, placeholder: 'e.g. tuesday-league', autocomplete: 'off', autocapitalize: 'none', spellcheck: false });
  const venue = text(LIMITS.venue, 'e.g. The Corner Bar');
  const who = text(LIMITS.who, 'Your name');
  const contact = text(LIMITS.contact, 'Email or phone number');
  const message = h('textarea', { rows: 3, maxlength: LIMITS.message, placeholder: 'Anything else? (optional)' });
  const error = h('p', { class: 'error', role: 'alert' });
  const send = h('button', { type: 'submit', class: 'primary' }, 'Send the request');

  // Suggest a code from the name, until they type one themselves.
  let typedCode = false;
  code.addEventListener('input', () => (typedCode = true));
  name.addEventListener('input', () => {
    if (!typedCode) code.value = cleanCode(name.value).slice(0, 30);
  });

  const submit = async (event: Event) => {
    event.preventDefault();
    const request = {
      name: name.value,
      venue: venue.value,
      code: cleanCode(code.value),
      who: who.value,
      contact: contact.value,
      message: message.value,
    };
    error.textContent = requestProblem(request) ?? '';
    if (error.textContent) return;
    if (!phoneMaySend()) {
      error.textContent = 'You’ve sent 5 requests today. Please try again tomorrow.';
      return;
    }
    send.disabled = true;
    try {
      if (await backend.findLeague(request.code)) {
        error.textContent = 'There’s already a league with that code. Choose another.';
        return;
      }
      await backend.requests.send(request);
      noteSent();
      replaceChildren(
        el,
        h('h1', null, 'Request sent'),
        h('p', null, `Thanks, ${request.who}! The owner will be in touch about ${request.name}.`),
        h('a', { class: 'button', href: '#/choose' }, 'Back to the start'),
      );
    } catch (e) {
      error.textContent = (e as Error).message === DAY_FULL ? DAY_FULL : 'Couldn’t send it. Check the internet connection and try again.';
    } finally {
      send.disabled = false;
    }
  };

  replaceChildren(
    el,
    h('h1', null, 'Request a league'),
    h('p', { class: 'muted' }, 'Leagues are set up by the app’s owner. Tell them about yours, and they’ll get back to you with its code.'),
    h(
      'form',
      { class: 'stack', onsubmit: submit },
      box('League name', name),
      box('League code you’d like', code, 'What your players will type to find the league.'),
      box('Where it plays', venue),
      box('Your name', who),
      box('How to reach you', contact, 'Only the owner sees this.'),
      box('Message', message),
      h('div', { class: 'row' }, send),
      error,
    ),
  );
  return { el };
};
