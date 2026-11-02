import { describe, expect, it } from 'vitest';
import {
  cleanName,
  createPlayer,
  createPlayers,
  earlierNames,
  findByName,
  NAME_KEPT_FOR,
  nameProblem,
  renamePlayer,
  setHidden,
  sortByName,
  splitNames,
} from '../src/players';

describe('players', () => {
  it('cleans up names', () => {
    expect(cleanName('  Big   Dave ')).toBe('Big Dave');
  });

  it('rejects empty, long and duplicate names', () => {
    const dave = createPlayer([], 'Dave');
    expect(nameProblem([], '   ')).toMatch(/Enter a name/);
    expect(nameProblem([], 'x'.repeat(31))).toMatch(/30 characters/);
    expect(nameProblem([dave], ' dave ')).toMatch(/already a player called Dave/);
    expect(nameProblem([dave], 'Sam')).toBeNull();
  });

  it('creates players with distinct ids', () => {
    const a = createPlayer([], 'Ann');
    const b = createPlayer([a], 'Bob');
    expect(a.id).not.toBe(b.id);
    expect(a).toMatchObject({ name: 'Ann', hidden: false });
    expect(() => createPlayer([a], 'ann')).toThrow();
  });

  it('renames a player, allowing a change of case of their own name', () => {
    const a = createPlayer([], 'ann');
    const b = createPlayer([a], 'Bob');
    expect(renamePlayer([a, b], a, 'Ann').name).toBe('Ann');
    expect(() => renamePlayer([a, b], a, 'bob')).toThrow();
  });

  it('hides and shows a player', () => {
    const a = createPlayer([], 'Ann');
    expect(setHidden(a, true).hidden).toBe(true);
    expect(setHidden(setHidden(a, true), false).hidden).toBe(false);
  });

  it('sorts by name ignoring case', () => {
    const names = sortByName([{ name: 'bob' }, { name: 'Ann' }, { name: 'carl' }]).map((p) => p.name);
    expect(names).toEqual(['Ann', 'bob', 'carl']);
  });
});

describe('adding several players at once', () => {
  it('splits on commas and ignores empty names', () => {
    expect(splitNames(' Ann,Bob ,, Big  Dave,')).toEqual(['Ann', 'Bob', 'Big Dave']);
  });

  it('creates the good names and reports the rest', () => {
    const ann = createPlayer([], 'Ann');
    const { created, rejected, problems } = createPlayers([ann], 'Bob, ann, Cat, bob');
    expect(created.map((p) => p.name)).toEqual(['Bob', 'Cat']);
    expect(rejected).toEqual(['ann', 'bob']);
    expect(problems).toEqual(['There is already a player called Ann.', 'There is already a player called Bob.']);
  });

  it('asks for a name when there is none', () => {
    expect(createPlayers([], ' , ')).toEqual({ created: [], rejected: [], problems: ['Enter a name.'] });
  });
});

describe('findByName', () => {
  it('ignores case and spaces', () => {
    const ann = createPlayer([], 'Ann Lee');
    expect(findByName([ann], ' ann   lee ')).toBe(ann);
    expect(findByName([ann], 'Ann')).toBeUndefined();
  });
});

describe('name changes', () => {
  const start = { id: 'p', name: 'Ann', hidden: false, createdAt: 0 };
  const rename = (p: Parameters<typeof renamePlayer>[1], name: string, now: number, unlimited = false) =>
    renamePlayer([p], p, name, { now, unlimited });
  const thrice = () => rename(rename(rename(start, 'B', 1), 'C', 2), 'D', 3);

  it('keeps earlier names for two weeks', () => {
    const p = rename(start, 'Annie', 100);
    expect(p.pastNames).toEqual([{ name: 'Ann', until: 100 }]);
    expect(earlierNames(p, 99 + NAME_KEPT_FOR).map((n) => n.name)).toEqual(['Ann']);
    expect(earlierNames(p, 100 + NAME_KEPT_FOR)).toEqual([]);
  });

  it('allows three in two weeks, or any number for the owner', () => {
    expect(() => rename(thrice(), 'E', 4)).toThrow(/too often/);
    expect(rename(thrice(), 'E', 4, true).name).toBe('E');
    expect(rename(thrice(), 'E', 1 + NAME_KEPT_FOR).pastNames!.map((n) => n.name)).toEqual(['B', 'C', 'D']);
  });

  it('always allows going back, without losing any name', () => {
    const back = rename(thrice(), 'Ann', 4);
    expect(back.name).toBe('Ann');
    expect(earlierNames(back, 5).map((n) => n.name)).toEqual(['D', 'C', 'B']);
    expect(() => rename(back, 'E', 5)).toThrow(/too often/);
  });

  it('counts nothing when the name stays the same', () => {
    expect(rename(start, ' Ann ', 1)).toBe(start);
  });
});
