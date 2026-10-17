import type { Backend } from '../backend';
import type { ExampleData } from '../example';
import data from '../example/league.json';

/** A league with played tournaments, for trying the dev server. */
export const TEST_CODE = 'test-league';

/**
 * Adds test-league to the browser-only version run by `npm run dev`, filled
 * with the example's players and tournaments, unless this browser already
 * has it (so changes made to it stay). Never part of a real build.
 */
export async function addTestLeague(backend: Backend): Promise<void> {
  if (await backend.findLeague(TEST_CODE)) return;
  const league = await backend.createLeague(TEST_CODE, 'Test Bar');
  const store = backend.store(league);
  const example = data as unknown as ExampleData;
  for (const player of example.players) await store.savePlayer(player);
  for (const t of example.tournaments) await store.saveTournament({ ...t, id: t.id.replace('example-', 'test-') });
}
