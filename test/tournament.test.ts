import { describe, expect, it } from 'vitest';
import { recordResult, resolve, withdraw } from '../src/bracket/resolve';
import { addToLosers } from '../src/bracket/late';
import { canEditPlayers, createTournament, defaultName, editPlayers, freeName, killerName, leagueNight, namedForItsDay, playing, nameTaken, renameProblem, shuffled, startedToday, tournamentNameProblem } from '../src/tournament';

describe('tournament', () => {
  it('shuffles without losing anyone', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const out = shuffled(items);
    expect([...out].sort((a, b) => a - b)).toEqual(items);
  });

  it('starts with a random draw and a bracket', () => {
    let seed = 0.123;
    const random = () => (seed = (seed * 9301 + 0.49297) % 1);
    // A Tuesday evening, in this computer's own time zone.
    const t = createTournament('  ', ['a', 'b', 'c', 'd', 'e'], random, new Date(2026, 11, 8, 20).getTime());
    expect(t.name).toMatch(/8/);
    expect([...t.players].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(t.bracket.matches.length).toBeGreaterThan(0);
    expect(t.bracket.results).toEqual([]);
  });
});

describe('defaultName', () => {
  it('is always in English, with the year, and is known as the name for its day', () => {
    const day = new Date(2026, 11, 11, 20, 14);
    expect(defaultName(new Date(2026, 11, 8, 20))).toBe('Tuesday 8 December 2026');
    expect(defaultName(day)).toBe('Friday 11 December 2026');
    expect(killerName(day)).toBe('Friday 11 December 2026 · Killer');
    expect(defaultName(new Date(2027, 0, 1, 19))).toBe('Friday 1 January 2027');
    expect(namedForItsDay({ name: defaultName(day), createdAt: day.getTime() })).toBe(true);
    expect(namedForItsDay({ name: killerName(day), createdAt: day.getTime() })).toBe(true);
    expect(namedForItsDay({ name: `${killerName(day)} 2`, createdAt: day.getTime() })).toBe(true);
    expect(namedForItsDay({ name: 'Christmas special', createdAt: day.getTime() })).toBe(false);
    expect(namedForItsDay({ name: defaultName(day), createdAt: new Date(2027, 11, 11).getTime() })).toBe(false);
    expect(namedForItsDay({ name: 'Thursday 10 December 2026', createdAt: day.getTime() })).toBe(false);
  });

  it('counts names from before they were always in English', () => {
    const at = new Date(2026, 11, 8, 20, 30).getTime();
    for (const name of [
      'Tuesday, December 8, 2026',
      'Tuesday, 8 December 2026',
      'Tuesday 8 December',
      'Tuesday 8 December · Killer',
      'Tuesday 8 December · Killer 2',
      'Tuesday, December 8, 2026 · Killer',
    ])
      expect(namedForItsDay({ name, createdAt: at }), name).toBe(true);
    // Named after midnight by the calendar, before a night lasted until 6 AM.
    expect(namedForItsDay({ name: 'Wednesday, December 9, 2026', createdAt: new Date(2026, 11, 9, 0, 40).getTime() })).toBe(true);
    expect(namedForItsDay({ name: 'Wednesday 9 December', createdAt: at })).toBe(false);
  });
});

describe('a league night', () => {
  it('goes on until 6 AM, for names and for what counts as tonight', () => {
    const tuesday = new Date(2026, 11, 8, 20, 0);
    const afterMidnight = new Date(2026, 11, 9, 1, 30);
    const lastMinute = new Date(2026, 11, 9, 5, 59);
    const morning = new Date(2026, 11, 9, 6, 0);
    expect(leagueNight(afterMidnight).getDate()).toBe(8);
    expect(leagueNight(lastMinute).getDate()).toBe(8);
    expect(leagueNight(morning).getDate()).toBe(9);
    // Over the end of a month and a year too.
    expect(leagueNight(new Date(2027, 0, 1, 2)).getFullYear()).toBe(2026);
    expect(defaultName(afterMidnight)).toBe(defaultName(tuesday));
    expect(killerName(lastMinute)).toBe(killerName(tuesday));
    expect(defaultName(morning)).not.toBe(defaultName(tuesday));
    expect(namedForItsDay({ name: defaultName(tuesday), createdAt: afterMidnight.getTime() })).toBe(true);
    const started = [{ id: 'tuesday', createdAt: new Date(2026, 11, 8, 21, 0).getTime() }];
    expect(startedToday(started, afterMidnight)?.id).toBe('tuesday');
    expect(startedToday(started, morning)).toBeUndefined();
    // One started after midnight counts for the night before, not the next one.
    const late = [{ id: 'late', createdAt: afterMidnight.getTime() }];
    expect(startedToday(late, new Date(2026, 11, 8, 23, 0))?.id).toBe('late');
    expect(startedToday(late, new Date(2026, 11, 9, 20, 0))).toBeUndefined();
  });
});

describe('startedToday', () => {
  it('finds the newest of today’s tournaments still being played', () => {
    const now = new Date(2026, 11, 11, 21, 0);
    const at = (h: number, day = 11) => new Date(2026, 11, day, h).getTime();
    const list = [
      { id: 'yesterday', createdAt: at(20, 10) },
      { id: 'locked', createdAt: at(20), locked: true },
      { id: 'deleted', createdAt: at(20, 11), deletedAt: at(20) },
      { id: 'early', createdAt: at(19) },
      { id: 'late', createdAt: at(20) },
    ];
    expect(startedToday(list, now)?.id).toBe('late');
    expect(startedToday(list.slice(0, 3), now)).toBeUndefined();
  });
});

describe('nameTaken', () => {
  it('matches names whatever their case or surrounding spaces, but not deleted ones', () => {
    const list = [{ name: 'Friday, December 11, 2026' }, { name: 'Old one', deletedAt: 1 }];
    expect(nameTaken('  friday, december 11, 2026 ', list)).toBe(true);
    expect(nameTaken('Friday, December 11, 2026 (late)', list)).toBe(false);
    expect(nameTaken('Old one', list)).toBe(false);
  });

  it('gives a second tournament on one night a default name of its own', () => {
    const list = [{ name: 'Tuesday 8 December 2026' }, { name: 'Tuesday 8 December 2026 · Killer' }, { name: 'Tuesday 8 December 2026 · Killer 2' }];
    expect(freeName('Friday 11 December 2026', list)).toBe('Friday 11 December 2026');
    expect(freeName('Tuesday 8 December 2026', list)).toBe('Tuesday 8 December 2026 · 2');
    expect(freeName('Tuesday 8 December 2026', [...list, { name: 'tuesday 8 december 2026 · 2' }])).toBe('Tuesday 8 December 2026 · 3');
    expect(freeName('Tuesday 8 December 2026 · Killer', list)).toBe('Tuesday 8 December 2026 · Killer 3');
    expect(freeName('Tuesday 8 December 2026', [{ name: 'Tuesday 8 December 2026', deletedAt: 1 }])).toBe('Tuesday 8 December 2026');
    const at = new Date(2026, 11, 8, 21).getTime();
    expect(namedForItsDay({ name: 'Tuesday 8 December 2026 · 2', createdAt: at })).toBe(true);
    expect(namedForItsDay({ name: 'Tuesday 8 December 2026 · Killer 3', createdAt: at })).toBe(true);
  });

  it('applies when renaming a tournament too, which may keep its own name in other capitals', () => {
    const list = [
      { id: 'a', name: 'Tuesday 8 December 2026' },
      { id: 'b', name: 'Cup night' },
      { id: 'c', name: 'Old one', deletedAt: 1 },
    ];
    expect(renameProblem({ id: 'a' }, '  ', list)).toBe('Enter a name.');
    expect(renameProblem({ id: 'a' }, 'cup NIGHT ', list)).toBe('There’s already a tournament called “cup NIGHT”.');
    expect(renameProblem({ id: 'a' }, 'tuesday 8 december 2026', list)).toBeNull();
    expect(renameProblem({ id: 'a' }, 'Old one', list)).toBeNull();
    expect(renameProblem({ id: 'a' }, 'Final', list)).toBeNull();
  });

  it('keeps names to 60 characters, long enough for any day’s', () => {
    expect(tournamentNameProblem('W'.repeat(60), [])).toBeNull();
    expect(tournamentNameProblem(` ${'W'.repeat(60)} `, [])).toBeNull();
    expect(tournamentNameProblem('W'.repeat(61), [])).toBe('Keep names to 60 characters.');
    expect(renameProblem({ id: 'a' }, 'W'.repeat(200), [])).toBe('Keep names to 60 characters.');
    expect(tournamentNameProblem('Wednesday 30 September 2026 · Killer 12', [])).toBeNull();
  });
});

describe('editing the players', () => {
  const start = createTournament('Tuesday', ['a', 'b', 'c', 'd', 'e']);

  it('keeps the order of those who stay, and puts new players anywhere', () => {
    const stay = start.players.filter((p) => p !== 'c');
    const last = editPlayers(start, { add: ['x'], remove: ['c'] }, () => 0.999);
    expect(last.players).toEqual([...stay, 'x']);
    expect(editPlayers(start, { add: ['x'], remove: ['c'] }, () => 0).players).toEqual(['x', ...stay]);
    const seated = [...resolve(last.bracket).values()].flatMap((v) => v.match.slots).flatMap((s) => ('seat' in s ? [s.seat] : []));
    expect(seated.sort()).toEqual([...last.players].sort());
    expect(last).toMatchObject({ id: start.id, name: start.name, createdAt: start.createdAt });
  });

  it('starts everyone level again, without withdrawals or late arrivals', () => {
    const late = addToLosers(start.bracket, start.players, 'late')!;
    const t = { ...start, lateLosers: late.lateLosers, bracket: withdraw(late.bracket, 'a'), undo: { label: 'Undo', players: start.players } };
    expect(playing(t).sort()).toEqual(['b', 'c', 'd', 'e', 'late']);
    const edited = editPlayers(t, { add: ['x'], remove: [] });
    expect([...edited.players].sort()).toEqual(['b', 'c', 'd', 'e', 'late', 'x']);
    expect(edited).not.toHaveProperty('lateLosers');
    expect(edited).not.toHaveProperty('undo');
    expect(edited.bracket.withdrawn ?? []).toEqual([]);
    expect(editPlayers(t, { add: ['a'], remove: [] }).players).toContain('a');
  });

  it('changes nothing when nobody comes or goes, and needs two players', () => {
    expect(editPlayers(start, { add: ['a'], remove: ['zed'] })).toBe(start);
    expect(() => editPlayers(start, { add: [], remove: ['a', 'b', 'c', 'd'] })).toThrow(/at least two/);
  });

  it('stops once a result is recorded', () => {
    const ready = [...resolve(start.bracket).values()].find((v) => v.state === 'ready')!;
    const played = { ...start, bracket: recordResult(start.bracket, ready.match.id, ready.players[0]!) };
    expect(canEditPlayers(start)).toBe(true);
    expect(canEditPlayers(played)).toBe(false);
    expect(canEditPlayers({ ...start, locked: true })).toBe(false);
    expect(() => editPlayers(played, { add: ['x'], remove: [] })).toThrow(/recorded/);
  });
});
