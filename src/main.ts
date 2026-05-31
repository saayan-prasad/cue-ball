import { LocalAccounts } from './account';
import { startApp } from './app';
import { APP_NAME } from './config';
import { LocalStore } from './store/local';
import './style.css';

document.title = APP_NAME;
startApp(document.querySelector<HTMLDivElement>('#app')!, { store: new LocalStore(), accounts: new LocalAccounts() });
