import { describe, expect, it } from 'vitest';
import { isConsistent } from '../src/bracket/resolve';
import { EXAMPLE_CODE, ExampleStore, PRACTICE_CODE, PracticeStore, withExample } from '../src/example';
import { isFinished } from '../src/lock';
import { memoryStorage } from '../src/store/local';
import { LocalBackend } from '../src/store/localBackend';

describe('the example league', () => {
  it('has finished, locked tournaments and one still being played', async () => {
    const all = await new ExampleStore().tournaments();
    expect(all.length).toBeGreaterThan(5);
    for (const t of all) expect(isConsistent(t.bracket)).toBe(true);
    const locked = all.filter((t) => t.locked);
    expect(locked.every(isFinished)).toBe(true);
    expect(all.filter((t) => !t.locked)).toHaveLength(1);
  });

  it('can only be looked at, even by the owner', async () => {
    const backend = withExample(new LocalBackend(memoryStorage()));
    expect(backend.accounts.current().role).toBe('owner');
    const example = (await backend.findLeague(EXAMPLE_CODE))!;
    expect(example.example).toBe(true);
    expect(backend.accountsFor(example).current().role).toBe('viewer');
    expect(backend.accountsFor(example).signIn).toBeUndefined();
    const store = backend.store(example);
    await expect(store.savePlayer({ id: 'x', name: 'X', hidden: false, createdAt: 0 })).rejects.toThrow(/example/);
    await expect(store.updateTournament('example-1', (t) => t)).rejects.toThrow(/example/);
  });

  it('keeps its code for itself, and leaves other leagues alone', async () => {
    const backend = withExample(new LocalBackend(memoryStorage()));
    await expect(backend.createLeague(EXAMPLE_CODE, '')).rejects.toThrow(/already a league/);
    const real = await backend.createLeague('noiret-pool', 'Noiret');
    expect(await backend.findLeague('noiret-pool')).toEqual(real);
    expect(backend.accountsFor(real).current().role).toBe('owner');
  });

  it('has a practice copy where everything works but nothing is kept', async () => {
    const backend = withExample(new LocalBackend(memoryStorage()));
    const practice = (await backend.findLeague(PRACTICE_CODE))!;
    expect(backend.accountsFor(practice).current().role).toBe('keyholder');
    const store = backend.store(practice) as PracticeStore;
    const before = (await store.players()).length;
    await store.savePlayer({ id: 'new', name: 'Sam', hidden: false, createdAt: 0 });
    expect(await store.players()).toHaveLength(before + 1);
    store.reset();
    expect(await store.players()).toHaveLength(before);
    await expect(backend.createLeague(PRACTICE_CODE, '')).rejects.toThrow(/already a league/);
  });
});
