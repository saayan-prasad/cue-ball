import { choiceDialog } from './dialog';

const KEY = 'cue-ball:theme';

/** The themes to choose from. Also in style.css. */
export const THEMES = [
  { id: 'mist', name: 'Mist', dark: false },
  { id: 'paper', name: 'Paper', dark: false },
  { id: 'stone', name: 'Stone', dark: false },
  { id: 'graphite', name: 'Graphite', dark: true },
  { id: 'slate', name: 'Slate', dark: true },
  { id: 'dusk', name: 'Dusk', dark: true },
] as const;

export type ThemeId = (typeof THEMES)[number]['id'];
const AUTOMATIC = 'automatic';

/** The theme picked on this phone, or null to follow the phone's light or dark setting. */
export function pickedTheme(): ThemeId | null {
  try {
    const id = localStorage.getItem(KEY);
    return THEMES.find((t) => t.id === id)?.id ?? null;
  } catch {
    return null;
  }
}

/** Applies the picked theme, if any, to the page. */
export function applyTheme(): void {
  const theme = pickedTheme();
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

/** What the Theme button says. */
export function themeLabel(): string {
  const theme = THEMES.find((t) => t.id === pickedTheme());
  return `Theme: ${theme ? theme.name : 'Automatic'}`;
}

/** Asks which theme to use, and remembers it on this phone. */
export async function chooseTheme(): Promise<void> {
  const current = pickedTheme() ?? AUTOMATIC;
  const mark = (id: string, label: string) => (id === current ? `✓ ${label}` : label);
  const picked = await choiceDialog({
    title: 'Theme',
    message: 'Automatic is Mist or Graphite, following your phone’s light or dark setting.',
    choices: [
      { value: AUTOMATIC, label: mark(AUTOMATIC, 'Automatic') },
      ...THEMES.map((t) => ({ value: t.id, label: mark(t.id, `${t.name} (${t.dark ? 'dark' : 'light'})`) })),
    ],
    list: true,
  });
  if (!picked) return;
  try {
    if (picked === AUTOMATIC) localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, picked);
  } catch {
    // not remembered, but still applied below
    if (picked !== AUTOMATIC) return void (document.documentElement.dataset.theme = picked);
  }
  applyTheme();
}
