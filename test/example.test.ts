import { describe, expect, it } from 'vitest';
import { isConsistent } from '../src/bracket/resolve';
import { EXAMPLE_CODE, ExampleStore, withExample } from '../src/example';
import { isFinished } from '../src/lock';
import { memoryStorage } from '../src/store/local';
import { isKiller } from '../src/tournament';
import { LocalBackend } from '../src/store/localBackend';

describe('the example league', () => {
  it('has finished, locked tournaments, and one tournament and one Killer game still being played', async () => {
    const all = await new ExampleStore().tournaments();
    expect(all.length).toBeGreaterThan(5);
    for (const t of all) if (!isKiller(t)) expect(isConsistent(t.bracket)).toBe(true);
    const locked = all.filter((t) => t.locked);
    expect(locked.every(isFinished)).toBe(true);
    const open = all.filter((t) => !t.locked);
    expect(open.filter(isKiller)).toHaveLength(1);
    expect(open.filter((t) => !isKiller(t))).toHaveLength(1);
  });

  it('lets anyone try anything, keeping nothing', async () => {
    const backend = withExample(new LocalBackend(memoryStorage()));
    const example = (await backend.findLeague(EXAMPLE_CODE))!;
    expect(example.example).toBe(true);
    expect(backend.accountsFor(example).current().role).toBe('member');
    expect(backend.accountsFor(example).signIn).toBeUndefined();
    const store = backend.store(example) as ExampleStore;
    const before = (await store.players()).length;
    await store.savePlayer({ id: 'new', name: 'Sam', hidden: false, createdAt: 0 });
    expect(await store.players()).toHaveLength(before + 1);
    store.reset();
    expect(await store.players()).toHaveLength(before);
  });

  it('keeps its code for itself, and leaves other leagues alone', async () => {
    const backend = withExample(new LocalBackend(memoryStorage()));
    await expect(backend.createLeague(EXAMPLE_CODE, '')).rejects.toThrow(/already a league/);
    await expect(backend.createLeague('practice', '')).rejects.toThrow(/already a league/);
    const real = await backend.createLeague('noiret-pool', 'Noiret');
    expect(await backend.findLeague('noiret-pool')).toEqual(real);
    expect(backend.accountsFor(real).current().role).toBe('owner');
  });

  it('is online when the site is, so it never says it is saved on this device only', () => {
    expect(new ExampleStore(true).online).toBe(true);
    expect(new ExampleStore().online).toBe(false);
  });
});
