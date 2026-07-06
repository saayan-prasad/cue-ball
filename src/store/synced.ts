import type { KeyValueStorage } from './local';
import type { Unsubscribe } from './store';

/** One change from the server: a saved item (with the server's save time) or a removed one. */
export type Change<T> = { type: 'saved'; item: T; savedAt: number | null } | { type: 'removed'; id: string };

/** Starts listening for everything saved after `since`; returns how to stop. */
export type Listen<T> = (
  since: number,
  onChanges: (changes: Change<T>[]) => void,
  onError: (error: Error) => void,
) => Unsubscribe;

interface Saved<T> {
  since: number;
  items: T[];
}

/** How long to wait for the server before showing this device's copy anyway. */
const PATIENCE = 3000;

/**
 * A collection kept in step with the server. This device keeps a copy, so
 * each visit downloads only what changed since the last one: finished
 * tournaments never change, so they are downloaded once. All watchers share
 * one connection.
 */
export class Synced<T extends { id: string }> {
  private items = new Map<string, T>();
  /** The newest server save time seen: the next visit asks only for later ones. */
  private since = 0;
  private watchers = new Set<(items: T[]) => void>();
  private stop?: Unsubscribe;
  private ready = false;
  private timer?: ReturnType<typeof setTimeout>;

  constructor(
    private listen: Listen<T>,
    private storage: KeyValueStorage,
    private key: string,
  ) {
    try {
      const saved = JSON.parse(storage.getItem(key) ?? 'null') as Saved<T> | null;
      if (saved) {
        this.since = saved.since;
        for (const item of saved.items) this.items.set(item.id, item);
      }
    } catch {
      // A damaged copy is simply downloaded again.
    }
  }

  all(): T[] {
    return [...this.items.values()];
  }

  /** Calls back once the server has answered (or after a short wait), then on every change. */
  watch(callback: (items: T[]) => void): Unsubscribe {
    this.watchers.add(callback);
    if (this.ready) callback(this.all());
    if (!this.stop) this.start();
    return () => {
      this.watchers.delete(callback);
      if (this.watchers.size === 0) this.end();
    };
  }

  /** The latest items, waiting for the server once if nothing is listening yet. */
  async fetch(): Promise<T[]> {
    if (this.ready) return this.all();
    return new Promise((resolve) => {
      const stop = this.watch((items) => {
        queueMicrotask(() => stop());
        resolve(items);
      });
    });
  }

  /** Shows a change made on this device straight away, before the server confirms it. */
  put(item: T): void {
    this.items.set(item.id, item);
    this.changed();
  }

  forget(id: string): void {
    this.items.delete(id);
    this.changed();
  }

  private start(): void {
    this.timer = setTimeout(() => this.markReady(), PATIENCE);
    this.stop = this.listen(
      this.since,
      (changes) => {
        for (const change of changes) {
          if (change.type === 'removed') {
            this.items.delete(change.id);
          } else {
            this.items.set(change.item.id, change.item);
            // Unconfirmed saves have no server time yet; they come back once confirmed.
            if (change.savedAt !== null) this.since = Math.max(this.since, change.savedAt);
          }
        }
        this.ready = true;
        this.changed();
      },
      (error) => {
        console.error(error);
        this.markReady();
      },
    );
  }

  private end(): void {
    clearTimeout(this.timer);
    this.stop?.();
    this.stop = undefined;
    this.ready = false;
  }

  private markReady(): void {
    if (this.ready) return;
    this.ready = true;
    this.changed();
  }

  private changed(): void {
    try {
      this.storage.setItem(this.key, JSON.stringify({ since: this.since, items: this.all() } satisfies Saved<T>));
    } catch {
      // Out of space: keep working, and download everything again next time.
      this.storage.removeItem(this.key);
    }
    if (!this.ready) return;
    const items = this.all();
    for (const watcher of this.watchers) watcher(items);
  }
}
