import type { Player, PlayerId } from '../players';
import type { Tournament } from '../tournament';
import type { Group, Store, Unsubscribe } from './store';

/** The subset of the browser's Storage that this needs, so tests can pass a fake. */
export type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

// Never change this prefix: it would orphan everything already saved.
export const PREFIX = 'cue-ball:';

/** Where a league's data is kept; without a league, the keys used before there were leagues. */
export function localKeys(league?: string) {
  const base = league ? `${PREFIX}league/${league}/` : PREFIX;
  return { players: base + 'players', tournaments: base + 'tournaments', group: base + 'group' };
}

/** Keeps everything in the browser's local storage, on this device only. */
export class LocalStore implements Store {
  /** False: what's saved here is on this device only. (The example league says otherwise; see ExampleStore.) */
  readonly online: boolean = false;
  private listeners = new Map<string, Set<() => void>>();

  protected keys: ReturnType<typeof localKeys>;

  constructor(
    private storage: KeyValueStorage = localStorage,
    league?: string,
  ) {
    this.keys = localKeys(league);
    // Another tab of the app changed something: tell this tab's watchers.
    if (typeof window !== 'undefined' && storage === window.localStorage) {
      window.addEventListener('storage', (event) => {
        if (event.key) this.notify(event.key);
      });
    }
  }

  watchGroup(callback: (group: Group) => void): Unsubscribe {
    return this.watch(this.keys.group, () => callback(this.read<Group>(this.keys.group, { venue: '' })));
  }

  async saveGroup(group: Group): Promise<void> {
    this.write(this.keys.group, group);
  }

  async players(): Promise<Player[]> {
    return this.read<Player[]>(this.keys.players, []);
  }

  async savePlayer(player: Player): Promise<void> {
    const players = this.read<Player[]>(this.keys.players, []);
    const index = players.findIndex((p) => p.id === player.id);
    if (index === -1) players.push(player);
    else players[index] = player;
    this.write(this.keys.players, players);
  }

  async updatePlayer(id: PlayerId, change: (player: Player) => Player): Promise<Player> {
    const current = (await this.players()).find((p) => p.id === id);
    if (!current) throw new Error('That player no longer exists.');
    const next = change(current);
    await this.savePlayer(next);
    return next;
  }

  async deletePlayer(id: PlayerId): Promise<void> {
    this.write(
      this.keys.players,
      this.read<Player[]>(this.keys.players, []).filter((p) => p.id !== id),
    );
  }

  watchPlayers(callback: (players: Player[]) => void): Unsubscribe {
    return this.watch(this.keys.players, () => callback(this.read<Player[]>(this.keys.players, [])));
  }

  async tournaments(): Promise<Tournament[]> {
    return this.allTournaments();
  }

  async tournament(id: string): Promise<Tournament | undefined> {
    return this.allTournaments().find((t) => t.id === id);
  }

  async saveTournament(tournament: Tournament): Promise<void> {
    const all = this.allTournaments();
    const index = all.findIndex((t) => t.id === tournament.id);
    if (index === -1) all.push(tournament);
    else all[index] = tournament;
    this.write(this.keys.tournaments, all);
  }

  async updateTournament(id: string, change: (tournament: Tournament) => Tournament): Promise<Tournament> {
    const current = this.allTournaments().find((t) => t.id === id);
    if (!current) throw new Error('That tournament no longer exists.');
    const next = change(current);
    await this.saveTournament(next);
    return next;
  }

  async deleteTournament(id: string): Promise<void> {
    this.write(
      this.keys.tournaments,
      this.allTournaments().filter((t) => t.id !== id),
    );
  }

  watchTournaments(callback: (tournaments: Tournament[]) => void): Unsubscribe {
    return this.watch(this.keys.tournaments, () => callback(this.allTournaments()));
  }

  watchTournament(id: string, callback: (tournament: Tournament | undefined) => void): Unsubscribe {
    return this.watch(this.keys.tournaments, () => callback(this.allTournaments().find((t) => t.id === id)));
  }

  private allTournaments(): Tournament[] {
    return this.read<Tournament[]>(this.keys.tournaments, []);
  }

  protected read<T>(key: string, fallback: T): T {
    const raw = this.storage.getItem(key);
    if (raw === null) return fallback;
    try {
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  }

  protected write(key: string, value: unknown): void {
    this.storage.setItem(key, JSON.stringify(value));
    this.notify(key);
  }

  protected watch(key: string, run: () => void): Unsubscribe {
    let set = this.listeners.get(key);
    if (!set) this.listeners.set(key, (set = new Set()));
    set.add(run);
    run();
    return () => set.delete(run);
  }

  private notify(key: string): void {
    for (const run of this.listeners.get(key) ?? []) run();
  }
}

/** A storage that forgets everything, for tests. */
export function memoryStorage(): KeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => void data.set(key, value),
    removeItem: (key) => void data.delete(key),
  };
}
