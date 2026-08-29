import { startTheme } from './ui/theme';
import { startApp } from './app';
import type { Backend } from './backend';
import { PracticeStore, withExample } from './example';
import { welcomeOnce } from './tour/choose';
import { setPractice } from './tour/practice';
import { APP_NAME } from './config';
import { LocalBackend } from './store/localBackend';
import './style.css';

document.title = APP_NAME;

/**
 * The live site (`npm run build`) and `npm run dev:online` use Firebase.
 * `npm run dev` and `npm run build:local` save in the browser only, so
 * trying things out never touches the real results.
 */
const online = import.meta.env.MODE === 'production' || import.meta.env.MODE === 'online';

async function backend(): Promise<Backend> {
  if (!online) return new LocalBackend();
  // Loaded only when needed, so the browser-only version stays small.
  const { connect } = await import('./firebase/connect');
  return connect();
}

// Before anything is drawn, so a picked theme never flashes the other one.
startTheme();
const root = document.querySelector<HTMLDivElement>('#app')!;
backend().then(
  (chosen) => {
    // The tutorial for running a league starts the practice league afresh.
    const practice = new PracticeStore();
    setPractice(practice);
    startApp(root, withExample(chosen, practice));
    welcomeOnce();
  },
  (error) => {
    console.error(error);
    root.textContent = 'Couldn’t start. Check the internet connection and reload the page.';
  },
);
