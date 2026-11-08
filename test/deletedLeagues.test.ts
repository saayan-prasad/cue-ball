import { describe, expect, it } from 'vitest';
import { keptUntil, LEAGUE_KEPT_FOR, tidyDeletedLeagues } from '../src/deletedLeagues';
import { withExample } from '../src/example';
import { memoryStorage } from '../src/store/local';
import { LocalBackend } from '../src/store/localBackend';

async function withLeague() {
  const storage = memoryStorage();
  const backend = withExample(new LocalBackend(storage));
  const store = backend.store(await backend.createLeague('noiret-pool', 'Noiret'));
  await store.savePlayer({ id: 'p1', name: 'Ann', hidden: false, createdAt: 1 });
  return { storage, backend, store };
}

describe('deleting a league', () => {
  it('closes it but keeps everything, so it can be brought back', async () => {
    const { backend } = await withLeague();
    await backend.deleteLeague('noiret-pool');
    expect(await backend.findLeague('noiret-pool')).toBeUndefined();
    const [deleted] = await tidyDeletedLeagues(backend);
    expect(deleted).toMatchObject({ code: 'noiret-pool', venue: 'Noiret' });

    await backend.restoreLeague('noiret-pool');
    const league = (await backend.findLeague('noiret-pool'))!;
    expect((await backend.store(league).players()).map((p) => p.name)).toEqual(['Ann']);
    expect(await backend.deletedLeagues()).toEqual([]);
  });

  it('tells pages showing it', async () => {
    const { backend, store } = await withLeague();
    const seen: boolean[] = [];
    store.watchGroup((g) => seen.push(g.deletedAt !== undefined));
    await backend.deleteLeague('noiret-pool');
    expect(seen).toEqual([false, true]);
  });

  it('keeps its code until it is removed for good, after 90 days', async () => {
    const { storage, backend } = await withLeague();
    await backend.deleteLeague('noiret-pool');
    await expect(backend.createLeague('noiret-pool', '')).rejects.toThrow(/deleted league still has that code/);
    const until = keptUntil((await backend.deletedLeagues())[0]);

    expect(await tidyDeletedLeagues(backend, until - 1)).toHaveLength(1);
    expect(storage.getItem('cue-ball:league/noiret-pool/players')).not.toBeNull();
    expect(await tidyDeletedLeagues(backend, until)).toEqual([]);
    expect(storage.getItem('cue-ball:league/noiret-pool/players')).toBeNull();

    const fresh = backend.store(await backend.createLeague('noiret-pool', ''));
    expect(await fresh.players()).toEqual([]);
    expect(LEAGUE_KEPT_FOR).toBe(90 * 24 * 60 * 60 * 1000);
  });

  it('never removes or brings back a league that isn’t deleted', async () => {
    const { backend } = await withLeague();
    await expect(backend.removeLeague('noiret-pool')).rejects.toThrow(/isn’t deleted/);
    await expect(backend.restoreLeague('noiret-pool')).rejects.toThrow(/isn’t deleted/);
    expect(await backend.findLeague('noiret-pool')).toEqual({ code: 'noiret-pool' });
  });
});
