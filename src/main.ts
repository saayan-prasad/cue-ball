import { APP_NAME } from './config';
import './style.css';

document.title = APP_NAME;
const app = document.querySelector<HTMLDivElement>('#app')!;
app.textContent = APP_NAME;
