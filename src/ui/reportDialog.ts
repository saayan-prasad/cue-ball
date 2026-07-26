import { MAX_CONTACT_LENGTH, MAX_REPORT_LENGTH, reportProblem, type NewReport, type Reports } from '../reports';
import { open } from './dialog';
import { h } from './dom';
import { toast } from './toast';

// One report a minute from each phone is plenty, and slows down anyone
// trying to flood the owner with them.
const LAST_SENT = 'cue-ball:last-report';
const WAIT = 60 * 1000;

/** Asks what went wrong and sends it to the owner. */
export function reportDialog(reports: Reports, where: Pick<NewReport, 'league' | 'page'>): void {
  const text = h('textarea', { rows: 5, maxlength: MAX_REPORT_LENGTH, required: true, placeholder: 'What happened, and what did you expect?' });
  const contact = h('input', { type: 'text', maxlength: MAX_CONTACT_LENGTH, autocomplete: 'off', placeholder: 'Optional' });
  const error = h('p', { class: 'error', role: 'alert' });
  const send = h('button', { type: 'submit', class: 'primary' }, 'Send');
  const dialog: HTMLDialogElement = h(
    'dialog',
    { class: 'dialog' },
    h(
      'form',
      {
        onsubmit: async (event: Event) => {
          event.preventDefault();
          const report = { ...where, text: text.value, contact: contact.value };
          error.textContent = reportProblem(report) ?? '';
          if (error.textContent) return;
          if (Date.now() - Number(localStorage.getItem(LAST_SENT) ?? 0) < WAIT) {
            error.textContent = 'You’ve just sent one. Wait a minute before sending another.';
            return;
          }
          send.disabled = true;
          try {
            await reports.send(report);
            localStorage.setItem(LAST_SENT, String(Date.now()));
            dialog.close('sent');
            toast('Thanks! The owner will see your report.');
          } catch {
            error.textContent = 'Couldn’t send it. Check the internet connection and try again.';
          } finally {
            send.disabled = false;
          }
        },
      },
      h('h2', null, 'Report a problem'),
      h('p', { class: 'muted small' }, 'Only the owner of the app reads these. Which page you’re on is sent with it.'),
      h('label', { class: 'field' }, h('span', null, 'What went wrong?'), text),
      h('label', { class: 'field' }, h('span', null, 'Your name or how to reach you'), contact),
      error,
      h(
        'div',
        { class: 'dialog-actions' },
        h('button', { type: 'button', onclick: () => dialog.close('cancel') }, 'Cancel'),
        send,
      ),
    ),
  );
  open(dialog, () => {});
  text.focus();
}
