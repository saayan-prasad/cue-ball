import { LocalAccounts } from './account';
import { startApp, type AppContext } from './app';
import { APP_NAME } from './config';
import { LocalStore } from './store/local';
import './style.css';

document.title = APP_NAME;

/**
 * The live site (`npm run build`) and `npm run dev:online` use Firebase.
 * `npm run dev` and `npm run build:local` save in the browser only, so
 * trying things out never touches the real results.
 */
const online = import.meta.env.MODE === 'production' || import.meta.env.MODE === 'online';

async function context(): Promise<AppContext> {
  if (!online) return { store: new LocalStore(), accounts: new LocalAccounts() };
  // Loaded only when needed, so the browser-only version stays small.
  const { connect } = await import('./firebase/connect');
  return connect();
}

const root = document.querySelector<HTMLDivElement>('#app')!;
context().then(
  (ctx) => startApp(root, ctx),
  (error) => {
    console.error(error);
    root.textContent = 'Couldn’t start. Check the internet connection and reload the page.';
  },
);
