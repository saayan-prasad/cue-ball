import { choiceDialog } from './dialog';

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

const DEFAULT: ThemeChoice = { family: 'grey', mode: 'automatic' };
const MODES: Mode[] = ['automatic', 'light', 'dark'];
const darkQuery = () => matchMedia('(prefers-color-scheme: dark)');

/** The theme picked on this phone, or Grey following the phone's setting. */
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
  const name = FAMILIES.find((f) => f.id === choice.family)!.name;
  return choice.mode === 'automatic' ? `Theme: ${name}` : `Theme: ${name}, ${choice.mode}`;
}

/** Asks which colours, then light, dark or automatic, and remembers it on this phone. */
export async function chooseTheme(): Promise<void> {
  const current = themeChoice();
  const mark = (on: boolean, label: string) => (on ? `✓ ${label}` : label);
  const family = (await choiceDialog({
    title: 'Theme',
    message: 'Each comes in light and dark.',
    choices: FAMILIES.map((f) => ({ value: f.id, label: mark(f.id === current.family, f.name) })),
    list: true,
  })) as Family | null;
  if (!family) return;
  // Show it straight away, while light or dark is chosen.
  applyTheme({ family, mode: current.mode });
  const mode = (await choiceDialog({
    title: FAMILIES.find((f) => f.id === family)!.name,
    message: 'Automatic follows your phone’s light or dark setting.',
    choices: MODES.map((m) => ({ value: m, label: mark(m === current.mode, m[0].toUpperCase() + m.slice(1)) })),
    list: true,
  })) as Mode | null;
  const choice = { family, mode: mode ?? current.mode };
  try {
    localStorage.setItem(KEY, JSON.stringify(choice));
  } catch {
    // not remembered, but still shown
  }
  applyTheme(choice);
}
