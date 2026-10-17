import { startTheme } from './ui/theme';
import { startApp } from './app';
import type { Backend } from './backend';
import { ExampleStore, withExample } from './example';
import { welcomeOnce } from './tour/choose';
import { setExampleStore } from './tour/example';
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
  async (chosen) => {
    // The dev server comes with a league to try (left out of real builds).
    if (!online && import.meta.env.DEV) await (await import('./dev/testLeague')).addTestLeague(chosen);
    // The tutorials start the example league afresh.
    const example = new ExampleStore(chosen.online);
    setExampleStore(example);
    startApp(root, withExample(chosen, example));
    welcomeOnce();
  },
  (error) => {
    console.error(error);
    root.textContent = 'Couldn’t start. Check the internet connection and reload the page.';
  },
);
