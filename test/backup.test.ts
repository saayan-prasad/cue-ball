import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup, restoreBackup } from '../src/backup';
import { createPlayer } from '../src/players';
import { LocalStore, memoryStorage } from '../src/store/local';
import { createTournament } from '../src/tournament';

describe('backups', () => {
  it('round-trips players and tournaments', async () => {
    const ann = createPlayer([], 'Ann');
    const t = createTournament('Tuesday', [ann.id, 'b']);
    const text = JSON.stringify(makeBackup([ann], [t], 5));
    const store = new LocalStore(memoryStorage());
    await restoreBackup(store, parseBackup(text));
    expect(await store.players()).toEqual([ann]);
    expect(await store.tournaments()).toEqual([t]);
  });

  it('replaces matching ids and keeps everything else', async () => {
    const store = new LocalStore(memoryStorage());
    const ann = createPlayer([], 'Ann');
    const bob = createPlayer([ann], 'Bob');
    await store.savePlayer(ann);
    await store.savePlayer(bob);
    await restoreBackup(store, makeBackup([{ ...ann, name: 'Annie' }], []));
    expect((await store.players()).map((p) => p.name).sort()).toEqual(['Annie', 'Bob']);
  });

  it('says how far it is', async () => {
    const ann = createPlayer([], 'Ann');
    const backup = makeBackup([ann], [createTournament('Tuesday', [ann.id, 'b'])]);
    const seen: string[] = [];
    await restoreBackup(new LocalStore(memoryStorage()), backup, true, (done, total) => seen.push(`${done}/${total}`));
    expect(seen).toEqual(['0/2', '1/2', '2/2']);
  });

  it('rejects files that are not backups', () => {
    expect(() => parseBackup('hello')).toThrow(/isn’t a backup/);
    expect(() => parseBackup('{"app":"other"}')).toThrow(/isn’t a backup/);
    expect(() => parseBackup('{"app":"cue-ball","version":2,"players":[],"tournaments":[]}')).toThrow(/newer/);
    expect(() => parseBackup('{"app":"cue-ball","version":1,"players":[{}],"tournaments":[]}')).toThrow(/damaged/);
  });
});
