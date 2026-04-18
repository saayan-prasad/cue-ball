import { h } from './dom';

interface ConfirmOptions {
  title: string;
  message?: string | Node;
  confirm?: string;
  cancel?: string;
  danger?: boolean;
}

/** Shows a modal question. Resolves true if the person confirmed. */
export function confirmDialog(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    const dialog = h(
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
          h('button', { value: 'cancel' }, options.cancel ?? 'Cancel'),
          h('button', { value: 'ok', class: options.danger ? 'danger' : 'primary', autofocus: true }, options.confirm ?? 'OK'),
        ),
      ),
    );
    open(dialog, () => resolve(dialog.returnValue === 'ok'));
  });
}

interface PromptOptions {
  title: string;
  label: string;
  value?: string;
  confirm?: string;
  /** Returns a message to show, or null if the value is fine. */
  check?: (value: string) => string | null;
}

/** Asks for one line of text. Resolves null if cancelled. */
export function promptDialog(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => {
    const input = h('input', { type: 'text', value: options.value ?? '', autocomplete: 'off' });
    const error = h('p', { class: 'error', role: 'alert' });
    const dialog = h(
      'dialog',
      { class: 'dialog' },
      h(
        'form',
        {
          method: 'dialog',
          onsubmit: (event: SubmitEvent) => {
            const submitter = event.submitter as HTMLButtonElement | null;
            if (submitter?.value === 'cancel') return;
            const problem = options.check?.(input.value) ?? null;
            if (problem) {
              event.preventDefault();
              error.textContent = problem;
              input.focus();
            }
          },
        },
        h('h2', null, options.title),
        h('label', { class: 'field' }, h('span', null, options.label), input),
        error,
        h(
          'div',
          { class: 'dialog-actions' },
          h('button', { value: 'cancel', formnovalidate: true }, 'Cancel'),
          h('button', { value: 'ok', class: 'primary' }, options.confirm ?? 'OK'),
        ),
      ),
    );
    open(dialog, () => resolve(dialog.returnValue === 'ok' ? input.value : null));
    input.select();
  });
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
