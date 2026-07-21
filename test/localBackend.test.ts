import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../src/store/local';
import { LocalBackend } from '../src/store/localBackend';

describe('LocalBackend', () => {
  it('keeps each pub’s players apart', async () => {
    const backend = new LocalBackend(memoryStorage());
    const a = backend.store(await backend.createPub('noiret_pool', 'Noiret'));
    const b = backend.store(await backend.createPub('other_pub', ''));
    await a.savePlayer({ id: 'p1', name: 'Ann', hidden: false, createdAt: 1 });
    expect(await a.players()).toHaveLength(1);
    expect(await b.players()).toEqual([]);
  });

  it('refuses codes that aren’t codes', async () => {
    const backend = new LocalBackend(memoryStorage());
    expect(await backend.findPub('No!')).toBeUndefined();
  });

  it('gives data saved before there were pubs to the first pub', async () => {
    const storage = memoryStorage();
    storage.setItem('cue-ball:players', JSON.stringify([{ id: 'p1', name: 'Ann', hidden: false, createdAt: 1 }]));
    const backend = new LocalBackend(storage);
    const first = backend.store(await backend.createPub('noiret_pool', ''));
    const second = backend.store(await backend.createPub('other_pub', ''));
    expect((await first.players()).map((p) => p.name)).toEqual(['Ann']);
    expect(await second.players()).toEqual([]);
    expect(storage.getItem('cue-ball:players')).toBeNull();
  });

  it('only opens pubs that were created', async () => {
    const backend = new LocalBackend(memoryStorage());
    expect(await backend.findPub('noiret_pool')).toBeUndefined();
    await backend.createPub('noiret_pool', 'Noiret Pool and Darts');
    expect(await backend.findPub('noiret_pool')).toEqual({ code: 'noiret_pool' });
    await expect(backend.createPub('noiret_pool', '')).rejects.toThrow(/already a pub/);
    await expect(backend.createPub('Bad code!', '')).rejects.toThrow(/3 to 30/);
  });

  it('names a new pub after where it plays', async () => {
    const backend = new LocalBackend(memoryStorage());
    const store = backend.store(await backend.createPub('noiret_pool', 'Noiret Pool and Darts'));
    const seen: string[] = [];
    store.watchGroup((g) => seen.push(g.venue))();
    expect(seen).toEqual(['Noiret Pool and Darts']);
  });
});
