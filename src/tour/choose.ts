import { choiceDialog } from '../ui/dialog';
import { followTutorial } from './follow';
import { runTutorial } from './run';

const WELCOMED = 'cue-ball:welcomed';

/** Asks which tutorial, if any, and starts it. */
export async function chooseTutorial(title = 'Would you like a tutorial?'): Promise<void> {
  const picked = await choiceDialog({
    title,
    message: 'It takes a few minutes, and you can skip it at any point.',
    choices: [
      { value: 'follow', label: 'Short tutorial: just going to follow play' },
      { value: 'run', label: 'Long tutorial: going to manage the league' },
    ],
    cancel: 'No thanks',
    // One above the other: the labels are too long to sit side by side.
    list: true,
    quietCancel: true,
  });
  if (picked === 'follow') followTutorial();
  if (picked === 'run') runTutorial();
}

/** The first time someone opens the app on a phone, asks whether they'd like a tutorial. */
export function welcomeOnce(): void {
  try {
    if (localStorage.getItem(WELCOMED)) return;
    localStorage.setItem(WELCOMED, String(Date.now()));
  } catch {
    return; // no storage: don't ask on every visit
  }
  // Not over a TV's big screen.
  if (/\/display$/.test(location.hash)) return;
  void chooseTutorial('Welcome to Cue Ball! Would you like a quick tutorial?');
}
