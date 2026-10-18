import { describe, expect, it } from 'vitest';
import { createTournament, defaultName, namedForItsDay, shuffled } from '../src/tournament';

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
