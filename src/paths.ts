/** Every page of a league lives under #/g/<code>, so links and QR codes open the right league. */
export function leagueHref(code: string, path = ''): string {
  return `#/g/${encodeURIComponent(code)}${path ? `/${path}` : ''}`;
}

export function goToLeague(code: string, path = ''): void {
  location.hash = leagueHref(code, path);
}

// The league this phone last opened, so the plain address goes straight back to it.
const LAST_LEAGUE = 'cue-ball:last-league';

export function lastLeague(): string | null {
  try {
    return localStorage.getItem(LAST_LEAGUE);
  } catch {
    return null;
  }
}

export function rememberLeague(code: string | null): void {
  try {
    if (code) localStorage.setItem(LAST_LEAGUE, code);
    else localStorage.removeItem(LAST_LEAGUE);
  } catch {
    // Private browsing can refuse storage: the league code is just asked again.
  }
}
