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
export const MODES: Mode[] = ['light', 'dark', 'automatic'];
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

/** Asks which colours to use, and remembers them on this phone. Light or dark is set separately. */
export async function chooseTheme(): Promise<void> {
  const current = themeChoice();
  const family = (await choiceDialog({
    title: 'Theme',
    message: 'Each comes in light and dark: pick which with Light, Dark or Auto at the bottom of the page.',
    choices: FAMILIES.map((f) => ({ value: f.id, label: f.id === current.family ? `✓ ${f.name}` : f.name })),
    list: true,
  })) as Family | null;
  if (family) save({ ...current, family });
}

/** Light, dark, or automatic (following the phone's setting), remembered on this phone. */
export function setMode(mode: Mode): void {
  save({ ...themeChoice(), mode });
}
