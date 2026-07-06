import { describe, expect, it } from 'vitest';
import { createPlayer } from '../src/players';
import { LocalStore, memoryStorage } from '../src/store/local';
import { createTournament } from '../src/tournament';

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

describe('LocalStore tournaments', () => {
  const make = () => createTournament('Tuesday', ['a', 'b', 'c']);

  it('saves, reads, updates and deletes tournaments', async () => {
    const store = new LocalStore(memoryStorage());
    const t = make();
    await store.saveTournament(t);
    expect(await store.tournament(t.id)).toEqual(t);
    const renamed = await store.updateTournament(t.id, (x) => ({ ...x, name: 'Wednesday' }));
    expect(renamed.name).toBe('Wednesday');
    expect((await store.tournaments()).map((x) => x.name)).toEqual(['Wednesday']);
    await store.deleteTournament(t.id);
    expect(await store.tournament(t.id)).toBeUndefined();
  });

  it('saves nothing if the change throws', async () => {
    const store = new LocalStore(memoryStorage());
    const t = make();
    await store.saveTournament(t);
    await expect(
      store.updateTournament(t.id, () => {
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    expect(await store.tournament(t.id)).toEqual(t);
  });

  it('watches one tournament', async () => {
    const store = new LocalStore(memoryStorage());
    const t = make();
    const seen: (string | undefined)[] = [];
    store.watchTournament(t.id, (x) => seen.push(x?.name));
    await store.saveTournament(t);
    await store.deleteTournament(t.id);
    expect(seen).toEqual([undefined, 'Tuesday', undefined]);
  });

  it('remembers where the group plays', async () => {
    const store = new LocalStore(memoryStorage());
    const seen: string[] = [];
    const stop = store.watchGroup((group) => seen.push(group.venue));
    await store.saveGroup({ venue: 'Noiret Pool and Darts' });
    stop();
    expect(seen).toEqual(['', 'Noiret Pool and Darts']);
  });
});
