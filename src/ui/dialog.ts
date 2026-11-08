import { h } from './dom';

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
  /** The first choice is the one Enter picks. */
  choices: { value: string; label: string }[];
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
        h('h2', null, options.title),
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
            options.choices.map((c, i) => h('button', { value: c.value, class: i === 0 ? 'primary' : null }, c.label)),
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
  message?: string;
  label: string;
  value?: string;
  confirm?: string;
  danger?: boolean;
  /** Returns a message to show, or null if the value is fine. */
  check?: (value: string) => string | null;
  /** Values offered as the person types. */
  suggestions?: string[];
}

/** Asks for one line of text. Resolves null if cancelled. */
export function promptDialog(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const listId = `suggest-${Math.random().toString(36).slice(2)}`;
    const input = h('input', {
      type: 'text',
      value: options.value ?? '',
      autocomplete: 'off',
      list: options.suggestions ? listId : null,
    });
    const datalist = options.suggestions
      ? h('datalist', { id: listId }, options.suggestions.map((value) => h('option', { value })))
      : null;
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
        datalist,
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

/**
 * Cancel must not be a submit button: pressing Enter in a form presses its
 * first submit button, and Cancel comes first.
 */
function cancelButton(dialog: () => HTMLDialogElement, label = 'Cancel', className?: string): HTMLButtonElement {
  return h('button', { type: 'button', class: className, onclick: () => dialog().close('cancel') }, label);
}

/** Shows a dialog with custom content; close it with dialog.close(value). */
export function open(dialog: HTMLDialogElement, onClose: () => void): void {
  document.body.append(dialog);
  dialog.addEventListener('close', () => {
    dialog.remove();
    onClose();
  });
  dialog.showModal();
}
