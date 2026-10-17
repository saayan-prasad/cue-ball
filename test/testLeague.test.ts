import { describe, expect, it } from 'vitest';
import { addTestLeague, TEST_CODE } from '../src/dev/testLeague';
import { memoryStorage } from '../src/store/local';
import { LocalBackend } from '../src/store/localBackend';

describe('the dev server’s test league', () => {
  it('is added once, with played tournaments, and then left alone', async () => {
    const backend = new LocalBackend(memoryStorage());
    await addTestLeague(backend);
    const store = backend.store((await backend.findLeague(TEST_CODE))!);
    const tournaments = await store.tournaments();
    expect(tournaments.length).toBe(10);
    expect(tournaments.filter((t) => !t.locked)).toHaveLength(1);
    await store.deleteTournament(tournaments[0].id);
    await addTestLeague(backend);
    expect(await store.tournaments()).toHaveLength(9);
  });
});
