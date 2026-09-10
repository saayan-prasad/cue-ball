import { choiceDialog } from './dialog';
import { h } from './dom';

const KEY = 'cue-ball:theme';

/** Sets of colours, each in light and dark. Also in style.css. */
export const FAMILIES = [
  { id: 'grey', name: 'Grey' },
  { id: 'warm', name: 'Warm grey' },
  { id: 'solarized', name: 'Solarized' },
  { id: 'catppuccin', name: 'Catppuccin' },
  { id: 'gruvbox', name: 'Gruvbox' },
  { id: 'nord', name: 'Nord' },
  { id: 'rose-pine', name: 'Rosé Pine' },
  { id: 'tokyo-night', name: 'Tokyo Night' },
] as const;

export type Family = (typeof FAMILIES)[number]['id'];
export type Mode = 'automatic' | 'light' | 'dark';
export interface ThemeChoice {
  family: Family;
  mode: Mode;
}

/** What a phone gets until someone picks a theme on it. */
const DEFAULT: ThemeChoice = { family: 'solarized', mode: 'light' };
export const MODES: Mode[] = ['light', 'dark', 'automatic'];
const darkQuery = () => matchMedia('(prefers-color-scheme: dark)');

/** The theme picked on this phone, or Solarized light. */
export function themeChoice(): ThemeChoice {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ThemeChoice> | null;
    const family = FAMILIES.find((f) => f.id === saved?.family)?.id;
    const mode = MODES.find((m) => m === saved?.mode);
    return family && mode ? { family, mode } : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

/** Shows the theme in use, and follows the phone's light or dark setting when it changes. */
export function applyTheme(choice = themeChoice()): void {
  const dark = choice.mode === 'dark' || (choice.mode === 'automatic' && darkQuery().matches);
  document.documentElement.dataset.family = choice.family;
  document.documentElement.dataset.theme = `${choice.family}-${dark ? 'dark' : 'light'}`;
}

let following = false;
function followPhone(): void {
  if (following) return;
  following = true;
  darkQuery().addEventListener('change', () => applyTheme());
}

export function startTheme(): void {
  applyTheme();
  followPhone();
}

/** What the Theme button says. */
export function themeLabel(choice = themeChoice()): string {
  return `Theme: ${FAMILIES.find((f) => f.id === choice.family)!.name}`;
}

function save(choice: ThemeChoice): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // not remembered, but still shown
  }
  applyTheme(choice);
}

/**
 * Asks which colours to use, with a Light | Dark | Auto switch below them
 * that applies straight away, and remembers both on this phone.
 */
export async function chooseTheme(): Promise<void> {
  const current = themeChoice();
  const family = (await choiceDialog({
    title: 'Theme',
    choices: FAMILIES.map((f) => ({ value: f.id, label: f.id === current.family ? `✓ ${f.name}` : f.name })),
    list: true,
    extra: modeSwitch(),
    // Show a theme while the pointer is over it.
    onHover: (hovered) => applyTheme(hovered ? { ...themeChoice(), family: hovered as Family } : themeChoice()),
  })) as Family | null;
  if (family) save({ ...themeChoice(), family });
  else applyTheme(); // closed without picking: back to the saved theme
}

/** Light, dark or automatic: three joined buttons, the chosen one filled. */
function modeSwitch(): HTMLElement {
  const names: Record<Mode, string> = { light: 'Light', dark: 'Dark', automatic: 'Auto' };
  const buttons = MODES.map((mode) =>
    h(
      'button',
      {
        type: 'button',
        title: mode === 'automatic' ? 'Follow this phone’s light or dark setting' : undefined,
        onclick: () => {
          save({ ...themeChoice(), mode });
          mark();
        },
      },
      names[mode],
    ),
  );
  const mark = () => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i] === themeChoice().mode)));
  mark();
  return h('div', { class: 'theme-mode' }, h('div', { class: 'segmented', role: 'group', 'aria-label': 'Light or dark' }, buttons));
}
