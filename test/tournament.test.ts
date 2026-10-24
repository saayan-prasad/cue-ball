import { describe, expect, it } from 'vitest';
import { createTournament, defaultName, namedForItsDay, nameTaken, shuffled, startedToday } from '../src/tournament';

describe('tournament', () => {
  it('shuffles without losing anyone', () => {
    const items = Array.from({ length: 20 }, (_, i) => i);
    const out = shuffled(items);
    expect([...out].sort((a, b) => a - b)).toEqual(items);
  });

  it('starts with a random draw and a bracket', () => {
    let seed = 0.123;
    const random = () => (seed = (seed * 9301 + 0.49297) % 1);
    const t = createTournament('  ', ['a', 'b', 'c', 'd', 'e'], random, Date.UTC(2026, 11, 8));
    expect(t.name).toMatch(/8/);
    expect([...t.players].sort()).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(t.bracket.matches.length).toBeGreaterThan(0);
    expect(t.bracket.results).toEqual([]);
  });
});

describe('defaultName', () => {
  it('includes the year, and is known as the name for its day', () => {
    const day = new Date(2026, 11, 11, 20, 14);
    expect(defaultName(day)).toContain('2026');
    expect(namedForItsDay({ name: defaultName(day), createdAt: day.getTime() })).toBe(true);
    expect(namedForItsDay({ name: 'Christmas special', createdAt: day.getTime() })).toBe(false);
    expect(namedForItsDay({ name: defaultName(day), createdAt: new Date(2027, 11, 11).getTime() })).toBe(false);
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
});
