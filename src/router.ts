export type RouteName = 'account' | 'home' | 'players' | 'newTournament' | 'tournament' | 'display' | 'notFound';

export interface Route {
  name: RouteName;
  params: Record<string, string>;
}

const patterns: [RouteName, string][] = [
  ['home', ''],
  ['players', 'players'],
  ['account', 'account'],
  ['newTournament', 'new'],
  ['tournament', 't/:id'],
  ['display', 't/:id/display'],
];

/** Turns a location hash such as "#/t/abc" into a route. */
export function parseRoute(hash: string): Route {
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
    if (matches) return { name, params };
  }
  return { name: 'notFound', params: {} };
}

export function navigate(path: string): void {
  location.hash = '#/' + path.replace(/^\//, '');
}
