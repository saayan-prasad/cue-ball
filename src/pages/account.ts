import { MIN_KEY_LENGTH, type SignIn } from '../account';
import type { Accounts } from '../account';
import type { PageFactory, TopPageFactory } from '../app';
import { goToLeague } from '../paths';
import { navigate } from '../router';
import { h, replaceChildren } from '../ui/dom';
import { toast } from '../ui/toast';

/** Signing in outside any league: only the owner can. */
export const accountPage: TopPageFactory = (backend) => accountView(backend.accounts, () => navigate(''));

/** Signing in with the league key or as the owner, and signing out. */
export const leagueAccountPage: PageFactory = ({ accounts, league }) => accountView(accounts, () => goToLeague(league.code));

function accountView(accounts: Accounts, done: () => void) {
  const el = h('section', { class: 'account' });
  const signIn = accounts.signIn;
  if (!signIn) {
    const lookAs = accounts.lookAs?.bind(accounts);
    const draw = () =>
      replaceChildren(
        el,
        h('h1', null, 'Sign in'),
        h('p', { class: 'muted' }, 'This copy of the app saves on this device only, so there is nothing to sign in to.'),
        lookAs && [
          h('h2', null, 'Look as'),
          h('p', { class: 'muted' }, 'To try it, see it as someone who isn’t the owner: they can run their league, but not unlock a finished tournament or see Reports.'),
          h(
            'div',
            { class: 'segmented', role: 'group', 'aria-label': 'Look as' },
            h('button', { type: 'button', 'aria-pressed': String(accounts.current().role === 'owner'), onclick: () => (lookAs('owner'), draw()) }, 'Owner'),
            h('button', { type: 'button', 'aria-pressed': String(accounts.current().role === 'member'), onclick: () => (lookAs('member'), draw()) }, 'Someone else'),
          ),
        ],
      );
    draw();
    return { el };
  }
  const render = () => {
    const role = accounts.current().role;
    if (role === 'viewer' || role === 'member') replaceChildren(el, ...signInForms(signIn, done));
    else replaceChildren(el, ...signedIn(signIn, role === 'owner'));
  };
  const stop = accounts.watch(render);
  return { el, dispose: stop };
}

/** Runs a form's action, showing any problem under the form and keeping the button from double taps. */
function submitter(form: HTMLFormElement, error: HTMLElement, run: () => Promise<void>) {
  return async (event: Event) => {
    event.preventDefault();
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]');
    error.textContent = '';
    if (button) button.disabled = true;
    try {
      await run();
    } catch (e) {
      error.textContent = (e as Error).message;
    } finally {
      if (button) button.disabled = false;
    }
  };
}

function signInForms(signIn: SignIn, done: () => void): HTMLElement[] {
  const key = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'League key', required: true });
  const keyError = h('p', { class: 'error', role: 'alert' });
  const keyForm: HTMLFormElement = h(
    'form',
    { class: 'card stack' },
    h('h2', null, 'Running tonight?'),
    h('p', { class: 'muted' }, 'Type the league key. This phone will remember it.'),
    h('div', { class: 'row' }, key, h('button', { type: 'submit', class: 'primary' }, 'Sign in')),
    keyError,
  );
  const withLeagueKey = signIn.withLeagueKey;
  keyForm.onsubmit = submitter(keyForm, keyError, async () => {
    await withLeagueKey?.(key.value);
    done();
  });

  const email = h('input', { type: 'email', autocomplete: 'username', placeholder: 'Email', 'aria-label': 'Email', required: true });
  const password = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Password', 'aria-label': 'Password', required: true });
  const ownerError = h('p', { class: 'error', role: 'alert' });
  const ownerForm: HTMLFormElement = h(
    'form',
    { class: 'stack' },
    email,
    password,
    h(
      'div',
      { class: 'row' },
      h('button', { type: 'submit', class: 'primary' }, 'Sign in'),
      h(
        'button',
        {
          type: 'button',
          class: 'link',
          onclick: async () => {
            ownerError.textContent = '';
            if (!email.value.trim()) {
              ownerError.textContent = 'Type your email first, then tap “Forgot password?” again.';
              return;
            }
            try {
              await signIn.resetPassword(email.value);
              toast('If that email has an account, a link to reset the password is on its way.');
            } catch (e) {
              ownerError.textContent = (e as Error).message;
            }
          },
        },
        'Forgot password?',
      ),
    ),
    ownerError,
  );
  ownerForm.onsubmit = submitter(ownerForm, ownerError, async () => {
    await signIn.asOwner(email.value, password.value);
    done();
  });

  // Without a league key, the owner's sign-in is the only one, so it's shown open.
  return withLeagueKey
    ? [
        h('h1', null, 'Sign in'),
        h('p', { class: 'muted' }, 'Anyone can follow the results without signing in. Signing in lets you record them.'),
        keyForm,
        h('details', { class: 'card' }, h('summary', null, 'Owner sign-in'), ownerForm),
      ]
    : [
        h('h1', null, 'Owner sign-in'),
        h('p', { class: 'muted' }, 'Anyone can follow the results without signing in. Only the owner can record them for now.'),
        h('div', { class: 'card' }, ownerForm),
      ];
}

function signedIn(signIn: SignIn, owner: boolean): HTMLElement[] {
  const parts: HTMLElement[] = [
    h('h1', null, owner ? 'Signed in as the owner' : 'Signed in with the league key'),
    h(
      'p',
      { class: 'muted' },
      owner
        ? 'You can do everything, including unlocking any finished tournament.'
        : 'This phone can record results. Finished tournaments can be unlocked for 24 hours.',
    ),
    h(
      'div',
      { class: 'row' },
      h(
        'button',
        {
          onclick: async () => {
            await signIn.signOut();
            toast('Signed out. This phone can now only follow the results.');
          },
        },
        'Sign out',
      ),
    ),
  ];
  const change = signIn.changeLeagueKey;
  if (!owner && change) parts.push(changeKeyForm(change));
  return parts;
}

function changeKeyForm(changeLeagueKey: (current: string, next: string) => Promise<void>): HTMLElement {
  const current = h('input', { type: 'password', autocomplete: 'current-password', placeholder: 'Current key', 'aria-label': 'Current league key', required: true });
  const next = h('input', { type: 'text', autocomplete: 'off', placeholder: 'New key', 'aria-label': 'New league key', required: true, minlength: MIN_KEY_LENGTH });
  const error = h('p', { class: 'error', role: 'alert' });
  const form: HTMLFormElement = h(
    'form',
    { class: 'stack' },
    h('p', { class: 'muted' }, 'For example after someone leaves the group. Other phones will ask for the new key.'),
    current,
    next,
    h('div', { class: 'row' }, h('button', { type: 'submit', class: 'primary' }, 'Change the key')),
    error,
  );
  form.onsubmit = submitter(form, error, async () => {
    if (next.value.trim().length < MIN_KEY_LENGTH) throw new Error(`Use at least ${MIN_KEY_LENGTH} characters.`);
    await changeLeagueKey(current.value, next.value);
    current.value = next.value = '';
    toast('The league key is changed. Tell whoever runs the nights.');
  });
  return h('details', { class: 'card' }, h('summary', null, 'Change the league key'), form);
}
