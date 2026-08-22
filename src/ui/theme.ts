const KEY = 'cue-ball:theme';

export type Theme = 'light' | 'dark';

/** The theme picked on this phone, if any; otherwise the phone's own setting is followed. */
function picked(): Theme | null {
  try {
    const theme = localStorage.getItem(KEY);
    return theme === 'light' || theme === 'dark' ? theme : null;
  } catch {
    return null;
  }
}

export function currentTheme(): Theme {
  return picked() ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
}

/** Applies the picked theme, if any, to the page. */
export function applyTheme(): void {
  const theme = picked();
  if (theme) document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}

/** Switches between light and dark, and remembers the choice on this phone. */
export function toggleTheme(): void {
  const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // not remembered, but still switched
  }
  document.documentElement.dataset.theme = next;
}
