import { describe, expect, it } from 'vitest';
import { createPlayer } from '../src/players';
import { LocalStore, memoryStorage } from '../src/store/local';

describe('LocalStore', () => {
  it('saves, updates and deletes players', async () => {
    const store = new LocalStore(memoryStorage());
    expect(await store.players()).toEqual([]);
    const ann = createPlayer([], 'Ann');
    await store.savePlayer(ann);
    await store.savePlayer({ ...ann, name: 'Anne' });
    expect((await store.players()).map((p) => p.name)).toEqual(['Anne']);
    await store.deletePlayer(ann.id);
    expect(await store.players()).toEqual([]);
  });

  it('keeps data between instances on the same storage', async () => {
    const storage = memoryStorage();
    await new LocalStore(storage).savePlayer(createPlayer([], 'Ann'));
    expect(await new LocalStore(storage).players()).toHaveLength(1);
  });

  it('tells watchers now and after each change, until they stop', async () => {
    const store = new LocalStore(memoryStorage());
    const seen: number[] = [];
    const stop = store.watchPlayers((players) => seen.push(players.length));
    await store.savePlayer(createPlayer([], 'Ann'));
    stop();
    await store.savePlayer(createPlayer([], 'Bob'));
    expect(seen).toEqual([0, 1]);
  });
});
