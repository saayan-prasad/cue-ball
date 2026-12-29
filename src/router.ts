import { OWNER_PAGE } from './config';
/** Pages that belong to one league, under #/g/<code>. */
export type LeagueRouteName = 'home' | 'players' | 'leagueAccount' | 'newTournament' | 'tournament' | 'display';
/** Pages outside any league. */
export type TopRouteName = 'landing' | 'choose' | 'account' | 'newLeague' | 'reports' | 'requestLeague' | 'notFound';
export type RouteName = LeagueRouteName | TopRouteName;

export interface Route {
  name: RouteName;
  params: Record<string, string>;
}

const patterns: [RouteName, string][] = [
  // The plain address: goes to the league this phone last opened, or asks for a code.
  ['landing', ''],
  // Always asks for a code, for switching to another league.
  ['choose', 'choose'],
  ['account', OWNER_PAGE],
  ['newLeague', 'new-league'],
  ['reports', 'reports'],
  ['requestLeague', 'request'],
  ['newLeague', 'new-league/:code'],
  ['home', 'g/:league'],
  ['players', 'g/:league/players'],
  ['leagueAccount', 'g/:league/account'],
  ['newTournament', 'g/:league/new'],
  ['tournament', 'g/:league/t/:id'],
  ['display', 'g/:league/t/:id/display'],
];

export function isLeagueRoute(name: RouteName): name is LeagueRouteName {
  return ['home', 'players', 'leagueAccount', 'newTournament', 'tournament', 'display'].includes(name);
}

/**
 * Turns a location hash such as "#/g/tuesday-league/t/abc" into a route. A
 * mangled address, such as a link cut off in the middle of an accented
 * letter, is Page not found.
 */
export function parseRoute(hash: string): Route {
  try {
    return readRoute(hash);
  } catch {
    return { name: 'notFound', params: {} };
  }
}

function readRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  for (const [name, pattern] of patterns) {
    const want = pattern.split('/').filter(Boolean);
    if (want.length !== parts.length) continue;
    const params: Record<string, string> = {};
    const matches = want.every((segment, i) => {
      if (segment.startsWith(':')) {
        params[segment.slice(1)] = decodeURIComponent(parts[i]);
        return true;
      }
      return segment === parts[i];
    });
    // League codes are lower case, but a link typed or pasted with capitals still works.
    if (matches && params.league) params.league = params.league.toLowerCase();
    if (matches) return { name, params };
  }
  return { name: 'notFound', params: {} };
}

export function navigate(path: string): void {
  location.hash = '#/' + path.replace(/^\//, '');
}
