import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../src/store/local';
import { LocalBackend } from '../src/store/localBackend';

describe('LocalBackend', () => {
  it('keeps each league’s players apart', async () => {
    const backend = new LocalBackend(memoryStorage());
    const a = backend.store(await backend.createLeague('noiret-pool', 'Noiret'));
    const b = backend.store(await backend.createLeague('other-league', ''));
    await a.savePlayer({ id: 'p1', name: 'Ann', hidden: false, createdAt: 1 });
    expect(await a.players()).toHaveLength(1);
    expect(await b.players()).toEqual([]);
  });

  it('refuses codes that aren’t codes', async () => {
    const backend = new LocalBackend(memoryStorage());
    expect(await backend.findLeague('No!')).toBeUndefined();
  });

  it('gives data saved before there were leagues to the first league', async () => {
    const storage = memoryStorage();
    storage.setItem('cue-ball:players', JSON.stringify([{ id: 'p1', name: 'Ann', hidden: false, createdAt: 1 }]));
    const backend = new LocalBackend(storage);
    const first = backend.store(await backend.createLeague('noiret-pool', ''));
    const second = backend.store(await backend.createLeague('other-league', ''));
    expect((await first.players()).map((p) => p.name)).toEqual(['Ann']);
    expect(await second.players()).toEqual([]);
    expect(storage.getItem('cue-ball:players')).toBeNull();
  });

  it('only opens leagues that were created', async () => {
    const backend = new LocalBackend(memoryStorage());
    expect(await backend.findLeague('noiret-pool')).toBeUndefined();
    await backend.createLeague('noiret-pool', 'Noiret Pool and Darts');
    expect(await backend.findLeague('noiret-pool')).toEqual({ code: 'noiret-pool' });
    await expect(backend.createLeague('noiret-pool', '')).rejects.toThrow(/already a league/);
    await expect(backend.createLeague('Bad code!', '')).rejects.toThrow(/3 to 30/);
  });

  it('names a new league after where it plays', async () => {
    const backend = new LocalBackend(memoryStorage());
    const store = backend.store(await backend.createLeague('noiret-pool', 'Noiret Pool and Darts'));
    const seen: string[] = [];
    store.watchGroup((g) => seen.push(g.venue))();
    expect(seen).toEqual(['Noiret Pool and Darts']);
  });
});
