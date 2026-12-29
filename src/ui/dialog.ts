import { plainName } from '../players';
import { h, replaceChildren } from './dom';

interface ConfirmOptions {
  title: string;
  message?: string | Node;
  confirm?: string;
  /** Set to false for a dialog that only tells something, with one button. */
  cancel?: string | false;
  danger?: boolean;
}

/** Shows a modal question. Resolves true if the person confirmed. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog: HTMLDialogElement = h(
      'dialog',
      { class: 'dialog' },
      h(
        'form',
        { method: 'dialog' },
        h('h2', null, options.title),
        options.message ? h('div', { class: 'dialog-body' }, options.message) : null,
        h(
          'div',
          { class: 'dialog-actions' },
          options.cancel !== false && cancelButton((): HTMLDialogElement => dialog, options.cancel),
          h('button', { value: 'ok', class: options.danger ? 'danger' : 'primary', autofocus: true }, options.confirm ?? 'OK'),
        ),
      ),
    );
    open(dialog, () => resolve(dialog.returnValue === 'ok'));
  });
}

interface ChoiceOptions {
  title: string;
  message?: string | Node;
  /** The first choice is the one Enter picks (unless `noDefault`). */
  choices: { value: string; label: string }[];
  /**
   * For choices that change something, such as who's leaving: none is
   * picked by Enter, and the focus starts on the heading, so a stray Enter
   * does nothing.
   */
  noDefault?: boolean;
  /** Show the choices as a list, for picking from many. */
  list?: boolean;
  /** The label of the button that picks nothing. */
  cancel?: string;
  /** Show that button as quiet text under the choices, for a "no thanks". */
  quietCancel?: boolean;
  /** Something more below the choices, such as other settings. */
  extra?: Node;
  /** Told which choice is under the pointer (or keyboard focus), and null when none is, for previews. */
  onHover?: (value: string | null) => void;
}

/** Asks the person to pick one of a few buttons. Resolves null if cancelled. */
export function choiceDialog(options: ChoiceOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const dialog: HTMLDialogElement = h(
      'dialog',
      { class: 'dialog' },
      h(
        'form',
        { method: 'dialog' },
        h('h2', options.noDefault ? { tabindex: -1, autofocus: true } : null, options.title),
        options.message ? h('div', { class: 'dialog-body' }, options.message) : null,
        options.list &&
          h(
            'div',
            { class: 'choice-list' },
            options.choices.map((c) => {
              const button = h('button', { value: c.value }, c.label);
              const hover = options.onHover;
              if (hover) {
                button.addEventListener('mouseenter', () => hover(c.value));
                button.addEventListener('mouseleave', () => hover(null));
                // Only keyboard focus: the first choice is focused when the dialog opens.
                button.addEventListener('focus', () => button.matches(':focus-visible') && hover(c.value));
                button.addEventListener('blur', () => hover(null));
              }
              return button;
            }),
          ),
        options.extra ?? null,
        h(
          'div',
          { class: options.quietCancel ? 'dialog-actions quiet-actions' : 'dialog-actions' },
          cancelButton((): HTMLDialogElement => dialog, options.cancel, options.quietCancel ? 'quiet' : undefined),
          !options.list &&
            options.choices.map((c, i) => h('button', { value: c.value, class: i === 0 ? 'primary' : null, autofocus: i === 0 && !options.noDefault }, c.label)),
        ),
      ),
    );
    open(dialog, () => {
      const picked = options.choices.find((c) => c.value === dialog.returnValue);
      resolve(picked ? picked.value : null);
    });
  });
}

interface PromptOptions {
  title: string;
  message?: string | Node;
  label: string;
  value?: string;
  confirm?: string;
  danger?: boolean;
  /** Returns a message to show, or null if the value is fine. */
  check?: (value: string) => string | null;
  /** The most characters the box takes. */
  maxLength?: number;
}

/** Asks for one line of text. Resolves null if cancelled. */
export function promptDialog(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const input = h('input', {
      type: 'text',
      value: options.value ?? '',
      autocomplete: 'off',
      maxlength: options.maxLength,
    });
    const error = h('p', { class: 'error', role: 'alert' });
    const dialog: HTMLDialogElement = h(
      'dialog',
      { class: 'dialog' },
      h(
        'form',
        {
          method: 'dialog',
          onsubmit: (event: SubmitEvent) => {
            const problem = options.check?.(input.value) ?? null;
            if (problem) {
              event.preventDefault();
              error.textContent = problem;
              input.focus();
            }
          },
        },
        h('h2', null, options.title),
        options.message ? h('div', { class: 'dialog-body' }, options.message) : null,
        h('label', { class: 'field' }, h('span', null, options.label), input),
        error,
        h(
          'div',
          { class: 'dialog-actions' },
          cancelButton((): HTMLDialogElement => dialog),
          h('button', { value: 'ok', class: options.danger ? 'danger' : 'primary' }, options.confirm ?? 'OK'),
        ),
      ),
    );
    open(dialog, () => resolve(dialog.returnValue === 'ok' ? input.value : null));
    input.select();
  });
}

interface NameOptions {
  title: string;
  /** Names to tap, in order. */
  names: string[];
  /** Names only shown once what's typed matches them. */
  moreNames?: string[];
  confirm: string;
  /** Returns a message to show, or null if a typed name is fine. */
  check: (name: string) => string | null;
}

/**
 * Asks for a name: one of those shown as buttons, which a tap picks straight
 * away, or another typed in. Typing narrows the buttons down. Resolves null if
 * cancelled.
 */
export function nameDialog(options: NameOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const { names, moreNames = [] } = options;
    let picked: string | null = null;
    const pick = (name: string) => {
      picked = name;
      dialog.close('ok');
    };
    const list = h('div', { class: 'name-list' });
    const draw = () => {
      const found = matching(input.value.trim() ? [...names, ...moreNames] : names, input.value);
      replaceChildren(list, found.map((name) => h('button', { type: 'button', onclick: () => pick(name) }, name)));
    };
    const input = h('input', { type: 'text', autocomplete: 'off', autocapitalize: 'words', spellcheck: false, oninput: draw });
    const error = h('p', { class: 'error', role: 'alert' });
    const dialog: HTMLDialogElement = h(
      'dialog',
      { class: 'dialog' },
      h(
        'form',
        {
          method: 'dialog',
          onsubmit: (event: SubmitEvent) => {
            event.preventDefault();
            const problem = options.check(input.value);
            if (!problem) return pick(input.value);
            error.textContent = problem;
            input.focus();
          },
        },
        // Takes the focus on a phone, where focusing the box would bring up the keyboard over the names.
        h('h2', { tabindex: -1, autofocus: true }, options.title),
        h('label', { class: 'field' }, h('span', null, names.length > 0 ? 'Tap a name, or type one' : 'Name'), input),
        error,
        list,
        h(
          'div',
          { class: 'dialog-actions' },
          cancelButton(() => dialog),
          h('button', { value: 'ok', class: 'primary' }, options.confirm),
        ),
      ),
    );
    draw();
    open(dialog, () => resolve(picked));
    // So the dialog doesn't change size while typing.
    list.style.minHeight = `${list.offsetHeight}px`;
    if (names.length === 0 || window.matchMedia('(pointer: fine)').matches) input.focus();
  });
}

/** The names with `typed` in them, ignoring capitals and accents: "zoe" finds Zoë. */
export function matching(names: readonly string[], typed: string): string[] {
  const wanted = plainName(typed);
  return names.filter((name) => plainName(name).includes(wanted));
}

/**
 * Cancel must not be a submit button: pressing Enter in a form presses its
 * first submit button, and Cancel comes first.
 */
function cancelButton(dialog: () => HTMLDialogElement, label = 'Cancel', className?: string): HTMLButtonElement {
  return h('button', { type: 'button', class: className, onclick: () => dialog().close('cancel') }, label);
}

/**
 * Shows a dialog with custom content; close it with dialog.close(value).
 * Going to another page (Back, a swipe back or a link) closes it as if
 * cancelled, so it can't act on a page that's no longer shown.
 */
export function open(dialog: HTMLDialogElement, onClose: () => void): void {
  document.body.append(dialog);
  // The page it was opened on: a move to this very address (as when the app
  // has just sent a plain address on to a league) isn't leaving it.
  const page = location.hash;
  const leave = () => {
    if (location.hash !== page) dialog.close('cancel');
  };
  window.addEventListener('hashchange', leave);
  dialog.addEventListener('close', () => {
    window.removeEventListener('hashchange', leave);
    dialog.remove();
    onClose();
  });
  // A tap on the dialog outside its buttons (such as the second tap of a
  // double tap that opened it) leaves the focus on the dialog itself: Enter
  // still picks the main choice.
  dialog.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || (event.target as Element).closest('button, input, textarea, select, a, summary')) return;
    const main = dialog.querySelector<HTMLButtonElement>('button[autofocus]');
    if (!main) return;
    event.preventDefault();
    main.click();
  });
  dialog.showModal();
}
