import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { collection, deleteDoc, deleteField, doc, getDoc, getDocs, serverTimestamp, setDoc, Timestamp, updateDoc, writeBatch } from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { OWNER_UID } from '../src/config';

const KEY_EMAIL = 'league1@cueball-tuesdays.web.app';

let env: RulesTestEnvironment;
const HOUR = 60 * 60 * 1000;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-cue-ball',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  });
});
afterAll(() => env.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  // The league in most of these tests is restricted, with a league key;
  // another restricted one has no key; "open-league" is the usual, open kind.
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'groups', 'tuesdays'), { venue: 'Noiret', keyEmail: KEY_EMAIL, restricted: true });
    await setDoc(doc(ctx.firestore(), 'groups', 'keyless'), { venue: 'Elsewhere', restricted: true });
    await setDoc(doc(ctx.firestore(), 'groups', 'open-league'), { venue: 'The Corner Bar' });
  });
});

const owner = () => env.authenticatedContext(OWNER_UID, { email: 'owner@example.com' }).firestore();
const league = () => env.authenticatedContext('league-user', { email: KEY_EMAIL }).firestore();
const stranger = () => env.authenticatedContext('someone', { email: 'someone@example.com' }).firestore();
const viewer = () => env.unauthenticatedContext().firestore();
type Db = ReturnType<typeof viewer>;

const tournamentRef = (db: Db, id = 't1') => doc(db, 'groups', 'tuesdays', 'tournaments', id);
const playerRef = (db: Db, id = 'p1') => doc(db, 'groups', 'tuesdays', 'players', id);
const tournament = (extra: object = {}) => ({ id: 't1', name: 'Tuesday', players: [], bracket: { matches: [], results: [] }, updatedAt: serverTimestamp(), ...extra });

/** Puts a tournament in place without any rules, as if saved earlier. */
async function existing(extra: object) {
  await env.withSecurityRulesDisabled((ctx) =>
    setDoc(tournamentRef(ctx.firestore()), { ...tournament(extra), updatedAt: Timestamp.now() }),
  );
}

describe('reading', () => {
  it('lets anyone follow the results', async () => {
    await existing({});
    await assertSucceeds(getDoc(tournamentRef(viewer())));
    await assertSucceeds(getDoc(doc(viewer(), 'groups', 'tuesdays')));
  });
});

describe('players and tournaments', () => {
  it('can be saved by the league and the owner only', async () => {
    await assertSucceeds(setDoc(tournamentRef(league()), tournament()));
    await assertSucceeds(setDoc(tournamentRef(owner(), 't2'), tournament({ id: 't2' })));
    await assertSucceeds(setDoc(playerRef(league()), { id: 'p1', name: 'Ann', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(tournamentRef(viewer(), 't3'), tournament({ id: 't3' })));
    await assertFails(setDoc(tournamentRef(stranger(), 't3'), tournament({ id: 't3' })));
    await assertFails(setDoc(playerRef(viewer(), 'p2'), { id: 'p2', name: 'Bob', updatedAt: serverTimestamp() }));
  });

  it('must carry the server’s time and their own id', async () => {
    await assertFails(setDoc(tournamentRef(league()), tournament({ updatedAt: Timestamp.fromMillis(0) })));
    await assertFails(setDoc(tournamentRef(league()), tournament({ id: 'other' })));
  });
});

describe('changing a player’s name', () => {
  const DAY = 24 * HOUR;
  const ref = (db: Db) => doc(db, 'groups', 'open-league', 'players', 'p1');
  const entry = (name: string, until = Date.now()) => ({ name, until });
  const save = (db: Db, name: unknown, pastNames?: object[], extra: object = {}) =>
    setDoc(ref(db), { id: 'p1', name, hidden: false, ...(pastNames ? { pastNames } : {}), updatedAt: serverTimestamp(), ...extra });
  const before = (name: string, pastNames?: object[]) =>
    env.withSecurityRulesDisabled((ctx) =>
      setDoc(ref(ctx.firestore()), { id: 'p1', name, hidden: false, ...(pastNames ? { pastNames } : {}), updatedAt: Timestamp.now() }),
    );

  it('must keep the old name', async () => {
    await before('Ann');
    await assertFails(save(viewer(), 'Rude'));
    await assertFails(save(viewer(), 'Rude', [entry('Someone')]));
    await assertFails(save(viewer(), 'Rude', [entry('Ann', Date.now() - 15 * DAY)]));
    await assertFails(save(viewer(), '', [entry('Ann')]));
    await assertSucceeds(save(viewer(), 'Annie', [entry('Ann')]));
  });

  it('can’t wipe or edit the earlier names', async () => {
    const past = [entry('A', Date.now() - DAY), entry('B')];
    await before('C', past);
    await assertFails(save(viewer(), 'C'));
    await assertFails(save(viewer(), 'C', [past[1]]));
    await assertFails(save(viewer(), 'D', [past[1], entry('C')]));
    await assertFails(save(viewer(), 'D', [entry('C')]));
    await assertSucceeds(save(viewer(), 'C', past, { hidden: true }));
    await assertSucceeds(save(viewer(), 'D', [...past, entry('C')]));
  });

  it('works three times in two weeks, except for the owner', async () => {
    const past = [entry('A', Date.now() - 13 * DAY), entry('B'), entry('C')];
    await before('D', past);
    await assertFails(save(viewer(), 'E', [past[1], past[2], entry('D')]));
    await assertFails(save(viewer(), 'E', [...past, entry('D')]));
    await assertSucceeds(save(owner(), 'E', [past[1], past[2], entry('D')]));
    const older = [entry('A', Date.now() - 15 * DAY), entry('B'), entry('C')];
    await before('D', older);
    await assertSucceeds(save(viewer(), 'E', [older[1], older[2], entry('D')]));
  });

  it('can always go back to an earlier one', async () => {
    const past = [entry('A', Date.now() - 2 * DAY), entry('B', Date.now() - DAY), entry('C')];
    for (const i of [0, 1, 2]) {
      await before('D', past);
      await assertSucceeds(save(viewer(), past[i].name, [...past.filter((_, j) => j !== i), entry('D')]));
    }
    await before('D', past);
    await assertFails(save(viewer(), 'A', [past[2], entry('D')]));
  });
});

describe('an open league', () => {
  const openTournament = (db: Db, id = 't1') => doc(db, 'groups', 'open-league', 'tournaments', id);
  const openPlayer = (db: Db, id = 'p1') => doc(db, 'groups', 'open-league', 'players', id);
  const before = (extra: object) =>
    env.withSecurityRulesDisabled((ctx) => setDoc(openTournament(ctx.firestore()), { ...tournament(extra), updatedAt: Timestamp.now() }));

  it('can be run by anyone with its code, signed in or not', async () => {
    await assertSucceeds(setDoc(openPlayer(viewer()), { id: 'p1', name: 'Ann', updatedAt: serverTimestamp() }));
    await assertSucceeds(setDoc(openTournament(viewer()), tournament()));
    await assertSucceeds(setDoc(openTournament(stranger(), 't2'), tournament({ id: 't2' })));
    await assertFails(setDoc(openTournament(viewer(), 't3'), tournament({ id: 'other' })));
  });

  it('lets anyone lock a tournament, but only the owner unlock it or change it once locked', async () => {
    await before({});
    await assertSucceeds(setDoc(openTournament(viewer()), tournament({ locked: true, finishedAt: Date.now() })));
    await assertFails(setDoc(openTournament(viewer()), tournament({ locked: false, finishedAt: Date.now() })));
    await assertFails(setDoc(openTournament(viewer()), tournament({ locked: true, name: 'Changed', finishedAt: Date.now() })));
    await assertSucceeds(setDoc(openTournament(owner()), tournament({ locked: false })));
  });

  it('can’t be renamed, deleted for good or listed by anyone but the owner', async () => {
    await before({ deletedAt: Date.now() - HOUR });
    await assertFails(deleteDoc(openTournament(viewer())));
    await assertFails(deleteDoc(openPlayer(viewer())));
    await assertFails(setDoc(doc(viewer(), 'groups', 'open-league'), { venue: 'Elsewhere', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(viewer(), 'groups', 'open-league'), { venue: 'The Corner Bar', restricted: false, updatedAt: serverTimestamp() }));
  });
});

describe('league keys', () => {
  it('only work for their own league', async () => {
    const elsewhere = (db: Db) => doc(db, 'groups', 'keyless', 'tournaments', 't1');
    await assertFails(setDoc(elsewhere(league()), tournament()));
    await assertSucceeds(setDoc(elsewhere(owner()), tournament()));
  });

  it('do nothing for a league without one', async () => {
    const someone = env.authenticatedContext('x', { email: 'someone@example.com' }).firestore();
    await assertFails(setDoc(doc(someone, 'groups', 'keyless', 'players', 'p1'), { id: 'p1', name: 'Ann', updatedAt: serverTimestamp() }));
  });
});

describe('locked tournaments', () => {
  it('stay open to the league for 24 hours after finishing', async () => {
    await existing({ locked: true, finishedAt: Date.now() - 2 * HOUR });
    await assertSucceeds(setDoc(tournamentRef(league()), tournament({ locked: false, finishedAt: Date.now() - 2 * HOUR })));
  });

  it('are closed to the league after that, but never to the owner', async () => {
    await existing({ locked: true, finishedAt: Date.now() - 25 * HOUR });
    await assertFails(setDoc(tournamentRef(league()), tournament({ locked: false })));
    await assertSucceeds(setDoc(tournamentRef(owner()), tournament({ locked: false })));
  });

  it('can’t be reopened by the league changing its finishing time', async () => {
    await existing({ locked: true, finishedAt: Date.now() - 25 * HOUR });
    await assertFails(setDoc(tournamentRef(league()), tournament({ locked: true, finishedAt: Date.now() })));
  });
});

describe('deleting', () => {
  it('lets the league remove a deleted tournament only after its 2 days', async () => {
    await existing({ deletedAt: Date.now() - HOUR });
    await assertFails(deleteDoc(tournamentRef(league())));
    await existing({ deletedAt: Date.now() - 49 * HOUR });
    await assertSucceeds(deleteDoc(tournamentRef(league())));
  });

  it('lets the owner remove anything, and nobody else', async () => {
    await existing({});
    await assertFails(deleteDoc(tournamentRef(league())));
    await assertFails(deleteDoc(tournamentRef(viewer())));
    await assertSucceeds(deleteDoc(tournamentRef(owner())));
  });
});

describe('the group', () => {
  it('can be renamed by the owner only', async () => {
    await assertSucceeds(setDoc(doc(owner(), 'groups', 'tuesdays'), { venue: 'Noiret', updatedAt: serverTimestamp() }));
    await assertFails(setDoc(doc(league(), 'groups', 'tuesdays'), { venue: 'Elsewhere', updatedAt: serverTimestamp() }));
  });
});

describe('leagues', () => {
  it('can be opened by code but listed only by the owner', async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), 'groups', 'noiret-pool'), { venue: 'Noiret' }));
    await assertSucceeds(getDoc(doc(viewer(), 'groups', 'noiret-pool')));
    await assertSucceeds(getDoc(doc(viewer(), 'groups', 'no-such-league')));
    await assertFails(getDocs(collection(viewer(), 'groups')));
    await assertFails(getDocs(collection(league(), 'groups')));
    await assertSucceeds(getDocs(collection(owner(), 'groups')));
  });

  it('can be created by the owner only, with a proper code', async () => {
    const make = (db: Db, code: string) => setDoc(doc(db, 'groups', code), { venue: 'X', updatedAt: serverTimestamp() });
    await assertSucceeds(make(owner(), 'new-league'));
    await assertFails(make(league(), 'own-league'));
    await assertFails(make(viewer(), 'strangers'));
    await assertFails(make(owner(), 'Bad Code'));
    await assertFails(make(owner(), 'example'));
    await assertFails(make(owner(), 'practice'));
  });
});

describe('a deleted league', () => {
  const openDoc = (db: Db, ...path: string[]) => doc(db, 'groups', 'open-league', ...path);
  const player = { id: 'p1', name: 'Ann', updatedAt: serverTimestamp() };
  const remove = (code: string) =>
    env.withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), 'groups', code), { deletedAt: Timestamp.now() }));

  it('can be deleted and brought back by the owner only', async () => {
    const change = (db: Db, deletedAt: unknown) => updateDoc(openDoc(db), { deletedAt, updatedAt: serverTimestamp() });
    await assertFails(change(viewer(), serverTimestamp()));
    await assertFails(change(stranger(), serverTimestamp()));
    await assertSucceeds(change(owner(), serverTimestamp()));
    await assertFails(change(viewer(), deleteField()));
    await assertSucceeds(change(owner(), deleteField()));
    await assertSucceeds(setDoc(openDoc(viewer(), 'players', 'p1'), player));
  });

  it('can’t be changed by anyone else while it’s deleted', async () => {
    await assertSucceeds(setDoc(openDoc(viewer(), 'tournaments', 't1'), tournament()));
    await remove('open-league');
    await assertFails(setDoc(openDoc(viewer(), 'players', 'p1'), player));
    await assertFails(setDoc(openDoc(viewer(), 'tournaments', 't1'), tournament({ name: 'Changed' })));
    await assertFails(setDoc(openDoc(viewer(), 'tournaments', 't2'), tournament({ id: 't2' })));

    await existing({ deletedAt: Date.now() - 49 * HOUR });
    await remove('tuesdays');
    await assertFails(setDoc(tournamentRef(league()), tournament()));
    await assertFails(deleteDoc(tournamentRef(league())));
  });

  it('can be removed for good by the owner only', async () => {
    await remove('open-league');
    await assertFails(deleteDoc(openDoc(viewer())));
    await assertSucceeds(deleteDoc(openDoc(owner())));
  });
});

describe('reports', () => {
  const report = (extra: object = {}) => ({
    id: 'r1', text: 'The bracket froze', contact: '', league: 'tuesdays', page: '#/g/tuesdays', done: false, createdAt: serverTimestamp(), ...extra,
  });
  const reportRef = (db: Db, id = 'r1') => doc(db, 'reports', id);

  it('can be sent by anyone, but read only by the owner', async () => {
    await assertSucceeds(setDoc(reportRef(viewer()), report()));
    await assertFails(getDoc(reportRef(viewer())));
    await assertFails(getDoc(reportRef(league())));
    await assertFails(getDocs(collection(viewer(), 'reports')));
    await assertSucceeds(getDoc(reportRef(owner())));
    await assertSucceeds(getDocs(collection(owner(), 'reports')));
  });

  it('must stay within limits', async () => {
    await assertFails(setDoc(reportRef(viewer()), report({ text: '' })));
    await assertFails(setDoc(reportRef(viewer()), report({ text: 'x'.repeat(2001) })));
    await assertFails(setDoc(reportRef(viewer()), report({ contact: 'x'.repeat(201) })));
    await assertFails(setDoc(reportRef(viewer()), report({ done: true })));
    await assertFails(setDoc(reportRef(viewer()), report({ extra: 'field' })));
    await assertFails(setDoc(reportRef(viewer()), report({ createdAt: Timestamp.fromMillis(0) })));
  });

  it('can’t be overwritten by someone else, only marked or removed by the owner', async () => {
    await assertSucceeds(setDoc(reportRef(viewer()), report()));
    await assertFails(setDoc(reportRef(viewer()), report({ text: 'Changed' })));
    await assertFails(deleteDoc(reportRef(viewer())));
    await assertSucceeds(updateDoc(reportRef(owner()), { done: true }));
    await assertFails(updateDoc(reportRef(owner()), { text: 'Changed' }));
    await assertSucceeds(deleteDoc(reportRef(owner())));
  });
});

describe('league requests', () => {
  const DAY = 24 * 60 * 60 * 1000;
  const today = () => Math.floor(Date.now() / DAY);
  const counterRef = (db: Db, day = today()) => doc(db, 'limits', `requests-${day}`);
  const requestRef = (db: Db, id = 'q1') => doc(db, 'requests', id);
  const ask = (extra: object = {}) => ({
    id: 'q1', name: 'Tuesday League', venue: 'The Corner Bar', code: 'tuesday-league', who: 'Sam', contact: 'sam@example.com',
    message: '', day: today(), done: false, createdAt: serverTimestamp(), ...extra,
  });
  /** Sends a request the way the app does: the day's counter goes up in the same save. */
  const send = async (db: Db, extra: object = {}, count = 0) => {
    const batch = writeBatch(db);
    batch.set(counterRef(db), { count: count + 1 });
    batch.set(requestRef(db, (extra as { id?: string }).id), ask(extra));
    await batch.commit();
  };
  const counted = (count: number) =>
    env.withSecurityRulesDisabled((ctx) => setDoc(counterRef(ctx.firestore()), { count }));

  it('can be sent by anyone, and read only by the owner', async () => {
    await assertSucceeds(send(viewer()));
    await assertFails(getDoc(requestRef(viewer())));
    await assertFails(getDocs(collection(league(), 'requests')));
    await assertSucceeds(getDoc(requestRef(owner())));
  });

  it('must be counted', async () => {
    await assertFails(setDoc(requestRef(viewer()), ask()));
    await counted(5);
    await assertFails(send(viewer(), {}, 6)); // skipping a number
    await assertSucceeds(send(viewer(), {}, 5));
  });

  it('stop at 100 a day', async () => {
    await counted(99);
    await assertSucceeds(send(viewer(), { id: 'q1' }, 99));
    await assertFails(send(viewer(), { id: 'q2' }, 100));
  });

  it('must stay within limits', async () => {
    await assertFails(send(viewer(), { code: 'Not A Code' }));
    await assertFails(send(viewer(), { name: '' }));
    await assertFails(send(viewer(), { contact: 'x'.repeat(201) }));
    await assertFails(send(viewer(), { message: 'x'.repeat(1001) }));
    await assertFails(send(viewer(), { done: true }));
    await assertFails(send(viewer(), { day: today() - 1 }));
    await assertFails(send(viewer(), { extra: 'field' }));
  });

  it('can only be marked dealt with or deleted, by the owner', async () => {
    await send(viewer());
    await assertFails(updateDoc(requestRef(viewer()), { done: true }));
    await assertFails(updateDoc(requestRef(owner()), { name: 'Changed' }));
    await assertSucceeds(updateDoc(requestRef(owner()), { done: true }));
    await assertSucceeds(deleteDoc(requestRef(owner())));
  });
});

