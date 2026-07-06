import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryStorage } from '../src/store/local';
import { Synced, type Change } from '../src/store/synced';

type Item = { id: string; v: number };

/** A pretend server: records what each connection asked for, and lets the test send changes. */
function fakeServer() {
  const asked: number[] = [];
  let send: (changes: Change<Item>[]) => void = () => {};
  let open = 0;
  return {
    asked,
    get open() {
      return open;
    },
    send: (changes: Change<Item>[]) => send(changes),
    listen: (since: number, onChanges: (changes: Change<Item>[]) => void) => {
      asked.push(since);
      send = onChanges;
      open++;
      return () => void open--;
    },
  };
}

describe('Synced', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('waits for the server, then remembers what it has for next time', () => {
    const storage = memoryStorage();
    const server = fakeServer();
    const first = new Synced<Item>(server.listen, storage, 'k');
    const seen: number[] = [];
    const stop = first.watch((items) => seen.push(items.length));
    expect(seen).toEqual([]); // nothing until the server answers
    server.send([
      { type: 'saved', item: { id: 'a', v: 1 }, savedAt: 100 },
      { type: 'saved', item: { id: 'b', v: 1 }, savedAt: 200 },
    ]);
    expect(seen).toEqual([2]);
    stop();

    // The next visit only asks for what changed after the newest save it saw.
    const again = new Synced<Item>(server.listen, storage, 'k');
    again.watch(() => {});
    expect(server.asked).toEqual([0, 200]);
    expect(again.all().map((i) => i.id)).toEqual(['a', 'b']);
  });

  it('does not move on past saves the server has not confirmed', () => {
    const storage = memoryStorage();
    const server = fakeServer();
    const list = new Synced<Item>(server.listen, storage, 'k');
    list.watch(() => {});
    server.send([{ type: 'saved', item: { id: 'a', v: 1 }, savedAt: 100 }]);
    server.send([{ type: 'saved', item: { id: 'a', v: 2 }, savedAt: null }]);
    new Synced<Item>(server.listen, storage, 'k').watch(() => {});
    expect(server.asked).toEqual([0, 100]);
  });

  it('shows its own copy if the server is slow to answer', () => {
    const storage = memoryStorage();
    storage.setItem('k', JSON.stringify({ since: 5, items: [{ id: 'a', v: 1 }] }));
    const server = fakeServer();
    const seen: number[] = [];
    new Synced<Item>(server.listen, storage, 'k').watch((items) => seen.push(items.length));
    vi.advanceTimersByTime(3000);
    expect(seen).toEqual([1]);
  });

  it('shares one connection between watchers and closes it when the last one stops', () => {
    const server = fakeServer();
    const list = new Synced<Item>(server.listen, memoryStorage(), 'k');
    const one = list.watch(() => {});
    const two = list.watch(() => {});
    expect(server.open).toBe(1);
    one();
    expect(server.open).toBe(1);
    two();
    expect(server.open).toBe(0);
  });

  it('applies removals and local changes', () => {
    const server = fakeServer();
    const list = new Synced<Item>(server.listen, memoryStorage(), 'k');
    let latest: Item[] = [];
    list.watch((items) => (latest = items));
    server.send([{ type: 'saved', item: { id: 'a', v: 1 }, savedAt: 1 }, { type: 'saved', item: { id: 'b', v: 1 }, savedAt: 2 }]);
    server.send([{ type: 'removed', id: 'a' }]);
    list.put({ id: 'c', v: 1 });
    list.forget('b');
    expect(latest.map((i) => i.id)).toEqual(['c']);
  });

  it('starts afresh from a damaged copy', () => {
    const storage = memoryStorage();
    storage.setItem('k', '{not json');
    const server = fakeServer();
    new Synced<Item>(server.listen, storage, 'k').watch(() => {});
    expect(server.asked).toEqual([0]);
  });
});
