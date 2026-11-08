import {
  collection, deleteDoc, doc, getDoc, onSnapshot, query, runTransaction, serverTimestamp, setDoc, Timestamp,
  where, type DocumentData, type DocumentSnapshot, type Firestore,
} from 'firebase/firestore';
import type { Player, PlayerId } from '../players';
import type { Tournament } from '../tournament';
import type { KeyValueStorage } from './local';
import type { Group, Store, Unsubscribe } from './store';
import { Synced, type Change, type Listen } from './synced';

/** Where this device keeps its copy of a league's players and tournaments. */
export function copyKey(db: Firestore, group: string, name: string): string {
  return `cue-ball:cloud:${db.app.options.projectId}/${group}/${name}`;
}

/**
 * Saves to Firestore, under groups/{group}/players and .../tournaments.
 * Every save stamps the server's time in `updatedAt`, so devices can ask for
 * just what changed since their last visit.
 */
export class FirestoreStore implements Store {
  readonly online = true;
  private playerList: Synced<Player>;
  private tournamentList: Synced<Tournament>;

  constructor(
    private db: Firestore,
    private group: string,
    storage: KeyValueStorage = localStorage,
  ) {
    const key = (name: string) => copyKey(db, group, name);
    this.playerList = new Synced(this.listen<Player>('players'), storage, key('players'));
    this.tournamentList = new Synced(this.listen<Tournament>('tournaments'), storage, key('tournaments'));
  }

  watchGroup(callback: (group: Group) => void): Unsubscribe {
    return onSnapshot(
      doc(this.db, 'groups', this.group),
      (snapshot) => {
        const deletedAt: unknown = snapshot.get('deletedAt', { serverTimestamps: 'estimate' });
        callback({
          venue: String(snapshot.get('venue') ?? ''),
          ...(deletedAt instanceof Timestamp ? { deletedAt: deletedAt.toMillis() } : {}),
        });
      },
      () => callback({ venue: '' }),
    );
  }

  async saveGroup(group: Group): Promise<void> {
    // Merged, so the league's other settings are kept.
    await setDoc(doc(this.db, 'groups', this.group), { ...group, updatedAt: serverTimestamp() }, { merge: true });
  }

  players(): Promise<Player[]> {
    return this.playerList.fetch();
  }

  async savePlayer(player: Player): Promise<void> {
    this.playerList.put(player);
    await setDoc(this.ref('players', player.id), stamped(player));
  }

  async updatePlayer(id: PlayerId, change: (player: Player) => Player): Promise<Player> {
    const ref = this.ref('players', id);
    const next = await runTransaction(this.db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) throw new Error('That player no longer exists.');
      const changed = change(unstamped<Player>(snapshot));
      transaction.set(ref, stamped(changed));
      return changed;
    });
    this.playerList.put(next);
    return next;
  }

  async deletePlayer(id: PlayerId): Promise<void> {
    this.playerList.forget(id);
    await deleteDoc(this.ref('players', id));
  }

  watchPlayers(callback: (players: Player[]) => void): Unsubscribe {
    return this.playerList.watch(callback);
  }

  tournaments(): Promise<Tournament[]> {
    return this.tournamentList.fetch();
  }

  async tournament(id: string): Promise<Tournament | undefined> {
    const snapshot = await getDoc(this.ref('tournaments', id));
    return snapshot.exists() ? unstamped<Tournament>(snapshot) : undefined;
  }

  async saveTournament(tournament: Tournament): Promise<void> {
    this.tournamentList.put(tournament);
    await setDoc(this.ref('tournaments', tournament.id), stamped(tournament));
  }

  async updateTournament(id: string, change: (tournament: Tournament) => Tournament): Promise<Tournament> {
    const ref = this.ref('tournaments', id);
    // Reads the latest copy on the server and saves only if nobody changed it meanwhile.
    const next = await runTransaction(this.db, async (transaction) => {
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists()) throw new Error('That tournament no longer exists.');
      const changed = change(unstamped<Tournament>(snapshot));
      transaction.set(ref, stamped(changed));
      return changed;
    });
    this.tournamentList.put(next);
    return next;
  }

  async deleteTournament(id: string): Promise<void> {
    this.tournamentList.forget(id);
    await deleteDoc(this.ref('tournaments', id));
  }

  watchTournaments(callback: (tournaments: Tournament[]) => void): Unsubscribe {
    return this.tournamentList.watch(callback);
  }

  watchTournament(id: string, callback: (tournament: Tournament | undefined) => void): Unsubscribe {
    // Shares the one connection for all tournaments, so opening one costs no extra downloads.
    return this.tournamentList.watch((all) => callback(all.find((t) => t.id === id)));
  }

  private ref(kind: 'players' | 'tournaments', id: string) {
    return doc(this.db, 'groups', this.group, kind, id);
  }

  private listen<T extends { id: string }>(kind: 'players' | 'tournaments'): Listen<T> {
    return (since, onChanges, onError) =>
      onSnapshot(
        query(collection(this.db, 'groups', this.group, kind), where('updatedAt', '>', Timestamp.fromMillis(since))),
        (snapshot) =>
          onChanges(
            snapshot.docChanges().flatMap((change): Change<T>[] => {
              // "Removed" also means a save from this device briefly dropped out of the
              // query until the server confirms its time, so it is not trusted as a
              // deletion. Deletions show on the phone that makes them; elsewhere the
              // only ones are tournaments already 2 days in the trash, hidden anyway.
              if (change.type === 'removed') return [];
              const pending = change.doc.metadata.hasPendingWrites;
              return [{ type: 'saved', item: unstamped<T>(change.doc), savedAt: pending ? null : savedAt(change.doc) }];
            }),
          ),
        onError,
      );
  }
}

function stamped(item: object): DocumentData {
  return { ...item, updatedAt: serverTimestamp() };
}

function unstamped<T>(snapshot: DocumentSnapshot): T {
  const { updatedAt: _, ...rest } = snapshot.data() ?? {};
  return rest as T;
}

function savedAt(snapshot: DocumentSnapshot): number | null {
  const value = snapshot.get('updatedAt');
  return value instanceof Timestamp ? value.toMillis() : null;
}
