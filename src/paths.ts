/** Every page of a league lives under #/g/<code>, so links and QR codes open the right league. */
export function leagueHref(code: string, path = ''): string {
  return `#/g/${encodeURIComponent(code)}${path ? `/${path}` : ''}`;
}

/**
 * The page a pasted link leads to, such as "#/g/tuesday-league/t/abc" for
 * https://cueball-tuesdays.web.app/#/g/tuesday-league/t/abc (with or without
 * the https://, or just the part from #, even with words around it), or
 * undefined if it isn't a league link.
 */
export function leagueLink(text: string): string | undefined {
  const at = text.indexOf('#/g/');
  if (at === -1) return undefined;
  // The link ends at a space, at the < > or quotes some apps wrap links in,
  // and before a full stop or bracket after it, as in "(…/#/g/example)."
  return text.slice(at).split(/[\s<>"'“”‘’]/)[0].replace(/[.,;:!?)\]]+$/, '');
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
    if (code) saveRecent([code, ...recentLeagues().filter((c) => c !== code)]);
  } catch {
    // Private browsing can refuse storage: the league code is just asked again.
  }
}

// The leagues this phone has opened, newest first, shown on the code page.
const RECENT = 'cue-ball:recent-leagues';
const MAX_RECENT = 8;

export function recentLeagues(): string[] {
  try {
    const saved = JSON.parse(localStorage.getItem(RECENT) ?? 'null') as unknown;
    if (Array.isArray(saved)) return saved.filter((c): c is string => typeof c === 'string');
    // Phones from before the list was kept still know their last league.
    const last = lastLeague();
    return last ? [last] : [];
  } catch {
    return [];
  }
}

/** Takes a league off this phone's list (and stops opening it by itself). */
export function forgetLeague(code: string): void {
  try {
    saveRecent(recentLeagues().filter((c) => c !== code));
    if (lastLeague() === code) localStorage.removeItem(LAST_LEAGUE);
  } catch {
    // nothing kept, so nothing to forget
  }
}

function saveRecent(codes: string[]): void {
  localStorage.setItem(RECENT, JSON.stringify(codes.slice(0, MAX_RECENT)));
}
