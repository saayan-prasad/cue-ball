/** Pages that belong to one pub, under #/g/<code>. */
export type PubRouteName = 'home' | 'players' | 'pubAccount' | 'newTournament' | 'tournament' | 'display';
/** Pages outside any pub. */
export type TopRouteName = 'landing' | 'choose' | 'account' | 'newPub' | 'reports' | 'notFound';
export type RouteName = PubRouteName | TopRouteName;

export interface Route {
  name: RouteName;
  params: Record<string, string>;
}

const patterns: [RouteName, string][] = [
  // The plain address: goes to the pub this phone last opened, or asks for a code.
  ['landing', ''],
  // Always asks for a code, for switching to another pub.
  ['choose', 'choose'],
  ['account', 'account'],
  ['newPub', 'new-pub'],
  ['reports', 'reports'],
  ['newPub', 'new-pub/:code'],
  ['home', 'g/:pub'],
  ['players', 'g/:pub/players'],
  ['pubAccount', 'g/:pub/account'],
  ['newTournament', 'g/:pub/new'],
  ['tournament', 'g/:pub/t/:id'],
  ['display', 'g/:pub/t/:id/display'],
];

export function isPubRoute(name: RouteName): name is PubRouteName {
  return ['home', 'players', 'pubAccount', 'newTournament', 'tournament', 'display'].includes(name);
}

/** Turns a location hash such as "#/g/noiret_pool/t/abc" into a route. */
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
