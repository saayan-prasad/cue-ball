import { describe, expect, it } from 'vitest';
import { memoryStorage } from '../src/store/local';
import { LocalBackend } from '../src/store/localBackend';

describe('LocalBackend', () => {
  it('keeps each pub’s players apart', async () => {
    const backend = new LocalBackend(memoryStorage());
    const a = backend.store((await backend.findPub('noiret_pool'))!);
    const b = backend.store((await backend.findPub('other_pub'))!);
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
    const first = backend.store((await backend.findPub('noiret_pool'))!);
    const second = backend.store((await backend.findPub('other_pub'))!);
    expect((await first.players()).map((p) => p.name)).toEqual(['Ann']);
    expect(await second.players()).toEqual([]);
    expect(storage.getItem('cue-ball:players')).toBeNull();
  });
});
