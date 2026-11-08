import type { Backend } from './backend';

/** How long a deleted league is kept, so the owner can bring it back: about three months. */
export const LEAGUE_KEPT_FOR = 90 * 24 * 60 * 60 * 1000;

/** A league the owner deleted. Nobody can open it, but its data is still there. */
export interface DeletedLeague {
  code: string;
  venue: string;
  deletedAt: number;
}

/** When a deleted league's time to be brought back is up. */
export function keptUntil(league: { deletedAt: number }): number {
  return league.deletedAt + LEAGUE_KEPT_FOR;
}

/**
 * The deleted leagues that can still be brought back, the latest first. Any
 * whose time is up are removed for good: there is no server of our own to do
 * it, so it happens when the owner looks.
 */
export async function tidyDeletedLeagues(
  backend: Pick<Backend, 'deletedLeagues' | 'removeLeague'>,
  now = Date.now(),
): Promise<DeletedLeague[]> {
  const all = await backend.deletedLeagues();
  for (const league of all) {
    // One that can't be removed now is tried again next time.
    if (now >= keptUntil(league)) await backend.removeLeague(league.code).catch(console.error);
  }
  return all.filter((league) => now < keptUntil(league)).sort((a, b) => b.deletedAt - a.deletedAt);
}
