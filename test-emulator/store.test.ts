import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import { connectFirestoreEmulator, doc, initializeFirestore, serverTimestamp, setDoc, terminate } from 'firebase/firestore';
import { afterEach, describe, expect, it } from 'vitest';
import { OWNER_UID } from '../src/config';
import { renamePlayer, setHidden } from '../src/players';
import { memoryStorage, type KeyValueStorage } from '../src/store/local';
import { FirestoreStore } from '../src/store/firestore';
import { FirebaseBackend } from '../src/firebase/backend';
import { FirestoreReports } from '../src/firebase/reports';
import { FirestoreRequests } from '../src/firebase/requests';
import type { LeagueRequest } from '../src/requests';
import type { Report } from '../src/reports';
import type { FirebaseAccounts } from '../src/firebase/accounts';
import type { Group } from '../src/store/store';
import type { Tournament } from '../src/tournament';
import { createTournament } from '../src/tournament';

const apps: FirebaseApp[] = [];
let group = '';

/** A phone nobody is signed in on. */
function viewerDb() {
  const app = initializeApp({ projectId: 'demo-cue-ball', apiKey: 'test' }, `viewer-${apps.length}-${Math.random()}`);
  apps.push(app);
  const db = initializeFirestore(app, {});
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  return db;
}

/** The owner's connection to the emulator. */
function ownerDb() {
  const app = initializeApp({ projectId: 'demo-cue-ball', apiKey: 'test' }, `owner-${apps.length}-${Math.random()}`);
  apps.push(app);
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080, { mockUserToken: { sub: OWNER_UID, user_id: OWNER_UID } });
  return db;
}

/** A phone signed in as the owner, talking to the emulator. */
function phone(storage: KeyValueStorage = memoryStorage()) {
  const app = initializeApp({ projectId: 'demo-cue-ball', apiKey: 'test' }, `phone-${apps.length}-${Math.random()}`);
  apps.push(app);
  const db = initializeFirestore(app, { ignoreUndefinedProperties: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080, { mockUserToken: { sub: OWNER_UID, user_id: OWNER_UID } });
  return new FirestoreStore(db, group, storage);
}

const next = <T>(watch: (callback: (value: T) => void) => () => void, until: (value: T) => boolean) =>
  new Promise<T>((resolve) => {
    const stop = watch((value) => {
      if (!until(value)) return;
      queueMicrotask(() => stop());
      resolve(value);
    });
  });

afterEach(async () => {
  for (const app of apps.splice(0)) await deleteApp(app);
});

describe('FirestoreStore', () => {
  it('shows one phone’s changes on another', async () => {
    group = `g${Date.now()}a`;
    const a = phone();
    const b = phone();
    const t = createTournament('Tuesday', ['p1', 'p2', 'p3']);
    await a.saveTournament(t);
    const seen = await next<Tournament[]>((cb) => b.watchTournaments(cb), (all) => all.length === 1);
    expect(seen[0]).toEqual(t);
    expect(seen[0]).not.toHaveProperty('updatedAt');

    await a.updateTournament(t.id, (latest) => ({ ...latest, name: 'Renamed' }));
    const renamed = await next<Tournament | undefined>((cb) => b.watchTournament(t.id, cb), (one) => one?.name === 'Renamed');
    expect(renamed?.players).toEqual(t.players);
  });

  it('never shows a tournament as gone while its own save is on the way', async () => {
    group = `g${Date.now()}b`;
    const a = phone();
    const t = createTournament('Tuesday', ['p1', 'p2']);
    await a.saveTournament(t);
    const counts: number[] = [];
    const stop = a.watchTournaments((all) => counts.push(all.length));
    await next<Tournament[]>((cb) => a.watchTournaments(cb), (all) => all.length === 1);
    for (let i = 0; i < 3; i++) await a.updateTournament(t.id, (latest) => ({ ...latest, name: `Name ${i}` }));
    await a.saveTournament({ ...t, name: 'Saved directly' });
    await new Promise((r) => setTimeout(r, 500));
    stop();
    expect(counts.length).toBeGreaterThan(0);
    expect(counts.every((n) => n === 1)).toBe(true);
  });

  it('downloads only what changed since the last visit', async () => {
    group = `g${Date.now()}c`;
    const storage = memoryStorage();
    const first = phone(storage);
    const one = createTournament('One', ['p1', 'p2']);
    const two = createTournament('Two', ['p1', 'p2']);
    await first.saveTournament(one);
    await first.saveTournament(two);
    await next<Tournament[]>((cb) => first.watchTournaments(cb), (all) => all.length === 2);
    await first.updateTournament(two.id, (t) => ({ ...t, name: 'Two again' }));
    await next<Tournament[]>((cb) => first.watchTournaments(cb), (all) => all.some((t) => t.name === 'Two again'));
    // Give the server's confirmation time to arrive and be remembered.
    await new Promise((r) => setTimeout(r, 500));

    // Later, on the same phone: only tournaments changed since are asked for.
    const later = phone(storage);
    const other = phone();
    await other.updateTournament(one.id, (t) => ({ ...t, name: 'One again' }));
    const all = await next<Tournament[]>((cb) => later.watchTournaments(cb), (list) => list.some((t) => t.name === 'One again'));
    expect(all.map((t) => t.name).sort()).toEqual(['One again', 'Two again']);
    const saved = JSON.parse(storage.getItem(`cue-ball:cloud:demo-cue-ball/${group}/tournaments`)!);
    expect(saved.since).toBeGreaterThan(0);
  });

  it('keeps where the league plays', async () => {
    group = `g${Date.now()}d`;
    const a = phone();
    await a.saveGroup({ venue: 'Noiret Pool and Darts' });
    const seen = await next<{ venue: string }>((cb) => phone().watchGroup(cb), (g) => g.venue !== '');
    expect(seen.venue).toBe('Noiret Pool and Darts');
  });
});

describe('renaming a player', () => {
  it('works for anyone with the code, keeping the old name, until it has changed too often', async () => {
    const league = `rename-${Date.now()}`;
    await setDoc(doc(ownerDb(), 'groups', league), { venue: '', updatedAt: serverTimestamp() });
    const store = new FirestoreStore(viewerDb(), league, memoryStorage());
    await store.savePlayer({ id: 'p1', name: 'Ann', hidden: false, createdAt: 1 });
    const rename = (name: string) => store.updatePlayer('p1', (latest) => renamePlayer([latest], latest, name));
    for (const name of ['B', 'C', 'D']) await rename(name);
    await expect(rename('E')).rejects.toThrow(/too often/);
    await store.updatePlayer('p1', (latest) => setHidden(latest, true));
    expect((await rename('Ann')).pastNames!.map((n) => n.name)).toEqual(['B', 'C', 'D']);
  });
});

describe('FirebaseBackend', () => {
  it('creates a league once, and finds it by its code', async () => {
    const backend = new FirebaseBackend(ownerDb(), {} as FirebaseAccounts, memoryStorage());
    const code = `league-${Date.now()}`;
    expect(await backend.findLeague(code)).toBeUndefined();
    await backend.createLeague(code, 'Noiret Pool and Darts');
    expect(await backend.findLeague(code)).toEqual({ code });
    await expect(backend.createLeague(code, 'Again')).rejects.toThrow(/already a league/);
    const venue = await next<{ venue: string }>((cb) => backend.store({ code }).watchGroup(cb), (g) => g.venue !== '');
    expect(venue.venue).toBe('Noiret Pool and Darts');
  });

  it('closes a deleted league on every phone, and can bring it back or remove it for good', async () => {
    const code = `gone-${Date.now()}`;
    const owner = new FirebaseBackend(ownerDb(), {} as FirebaseAccounts, memoryStorage());
    const guest = new FirebaseBackend(viewerDb(), {} as FirebaseAccounts, memoryStorage());
    // A phone that opens the league once, and then not again until the code is used for another.
    const away = memoryStorage();
    const visit = async () => {
      const backend = new FirebaseBackend(viewerDb(), {} as FirebaseAccounts, away);
      return backend.store((await backend.findLeague(code))!).players();
    };
    const store = owner.store(await owner.createLeague(code, 'Noiret'));
    await store.savePlayer({ id: 'p1', name: 'Ann', hidden: false, createdAt: 1 });
    await store.saveTournament(createTournament('Tuesday', ['p1', 'p2']));
    expect(await guest.store({ code }).players()).toHaveLength(1);
    expect(await visit()).toHaveLength(1);
    expect(await visit()).toHaveLength(1);

    const closed = next<Group>((cb) => guest.store({ code }).watchGroup(cb), (g) => g.deletedAt !== undefined);
    await owner.deleteLeague(code);
    expect(Math.abs((await closed).deletedAt! - Date.now())).toBeLessThan(60_000);
    expect(await guest.findLeague(code)).toBeUndefined();
    await expect(owner.createLeague(code, 'Again')).rejects.toThrow(/deleted league/);
    await expect(guest.deletedLeagues()).rejects.toThrow();
    expect((await owner.deletedLeagues()).find((l) => l.code === code)).toMatchObject({ code, venue: 'Noiret' });

    await owner.restoreLeague(code);
    expect(await guest.findLeague(code)).toEqual({ code });
    expect((await guest.store({ code }).players()).map((p) => p.name)).toEqual(['Ann']);
    expect(await guest.store({ code }).tournaments()).toHaveLength(1);
    await expect(owner.removeLeague(code)).rejects.toThrow(/isn’t deleted/);

    await owner.deleteLeague(code);
    expect(await guest.findLeague(code)).toBeUndefined();
    await owner.removeLeague(code);
    expect((await owner.deletedLeagues()).some((l) => l.code === code)).toBe(false);
    await owner.createLeague(code, 'A new one');
    expect(await owner.store({ code }).players()).toEqual([]);
    expect(await visit()).toEqual([]);
  });
});

describe('FirestoreReports', () => {
  it('takes a report from anyone and shows it to the owner', async () => {
    const text = `The bracket froze ${Date.now()}`;
    await new FirestoreReports(viewerDb()).send({ text, contact: 'Ann', league: 'noiret-pool', page: '#/g/noiret-pool' });
    const owner = new FirestoreReports(ownerDb());
    const seen = await next<Report[]>((cb) => owner.watch(cb), (list) => list.some((r) => r.text === text));
    const mine = seen.find((r) => r.text === text)!;
    expect(mine).toMatchObject({ contact: 'Ann', league: 'noiret-pool', done: false });
    expect(mine.createdAt).toBeGreaterThan(0);
    await owner.setDone(mine.id, true);
    await owner.remove(mine.id);
  });
});

describe('FirestoreRequests', () => {
  it('takes requests from anyone, counting them, and shows them to the owner', async () => {
    const name = `League ${Date.now()}`;
    const phone = new FirestoreRequests(viewerDb());
    const request = { name, venue: 'The Corner Bar', code: 'tuesday-league', who: 'Sam', contact: 'sam@example.com', message: '' };
    await phone.send(request);
    await phone.send({ ...request, name: `${name} again` });
    const owner = new FirestoreRequests(ownerDb());
    const seen = await next<LeagueRequest[]>((cb) => owner.watch(cb), (list) => list.filter((r) => r.name.startsWith(name)).length === 2);
    expect(seen.find((r) => r.name === name)).toMatchObject({ code: 'tuesday-league', who: 'Sam', done: false });
  });
});

