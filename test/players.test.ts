import { describe, expect, it } from 'vitest';
import {
  addedMessage,
  cleanName,
  createPlayer,
  createPlayers,
  type LookalikeAnswer,
  type Player,
  earlierNames,
  findByName,
  howItDiffers,
  namedAs,
  listNames,
  lookalike,
  newNameProblem,
  plainName,
  NAME_KEPT_FOR,
  nameProblem,
  renamePlayer,
  secondTap,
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
  it('splits on commas and semicolons and ignores empty names', () => {
    expect(splitNames(' Ann,Bob ,, Big  Dave,')).toEqual(['Ann', 'Bob', 'Big Dave']);
    expect(splitNames('Wes;Xia; ;Yan, Zed')).toEqual(['Wes', 'Xia', 'Yan', 'Zed']);
  });

  it('creates the good names, and says which were already players and which couldn’t be used', async () => {
    const ann = createPlayer([], 'Ann');
    const added = await createPlayers([ann], `Bob; ann, Cat, bob, ${'x'.repeat(31)}, ANN`);
    expect(added.created.map((p) => p.name)).toEqual(['Bob', 'Cat']);
    expect(added.existing).toEqual([ann]);
    expect(added.rejected).toEqual(['x'.repeat(31)]);
    expect(addedMessage(added)).toEqual({
      done: 'Added Bob and Cat.',
      failed: `Ann is already a player, so not added again. ${'x'.repeat(20)}… wasn’t added: keep names to 30 characters.`,
    });
  });

  it('on New tournament, says names already in the league were ticked', async () => {
    const [ada, bob] = [createPlayer([], 'Ada'), createPlayer([], 'Bob')];
    const added = await createPlayers([ada, bob], 'ada, Cat');
    expect(addedMessage(added, { ticking: true })).toEqual({ done: 'Added Cat. Ada was already a player: ticked.', failed: '' });
    expect(addedMessage(await createPlayers([ada, bob], 'Ada; BOB'), { ticking: true }).done).toBe('Ada and Bob were already players: ticked.');
  });

  it('lists names the way people say them', () => {
    expect(listNames(['Ann'])).toBe('Ann');
    expect(listNames(['Ann', 'Bob'])).toBe('Ann and Bob');
    expect(listNames(['Ann', 'Bob', 'Cat'])).toBe('Ann, Bob and Cat');
    const [a, b] = [createPlayer([], 'Ann'), createPlayer([], 'Bob')];
    expect(addedMessage({ created: [], existing: [a, b], rejected: [], problems: [] }).failed).toBe('Ann and Bob are already players, so not added again.');
  });

  it('asks for a name when there is none', async () => {
    expect(await createPlayers([], ' ; , ')).toEqual({ created: [], existing: [], rejected: [], problems: ['Enter a name.'] });
  });
});

describe('names that only differ by accents', () => {
  const celine = createPlayer([], 'Céline');
  const zoe = createPlayer([celine], 'Zoë');
  const league = [celine, zoe];

  it('are found, capitals too, but exact names aren’t lookalikes', () => {
    expect(plainName('  Zoë  Ann ')).toBe('zoe ann');
    expect(lookalike(league, 'Celine')).toBe(celine);
    expect(lookalike(league, ' ZOE ')).toBe(zoe);
    expect(lookalike(league, 'céline')).toBe(celine);
    expect(lookalike(league, 'CÉLINE')).toBe(celine);
    expect(lookalike(league, ' Céline ')).toBeUndefined(); // simply her
    expect(lookalike(league, 'Celine M.')).toBeUndefined();
    expect(lookalike(league, 'Celine', celine.id)).toBeUndefined(); // renaming Céline to Celine
    expect(newNameProblem(league, 'celine')).toMatch(/looks too like Céline/);
    expect(newNameProblem(league, 'Celine M.')).toBeNull();
  });

  it('ask whether it’s the same person, and then use them, a name that tells them apart, or nothing', async () => {
    const asked: string[] = [];
    const answers: Record<string, LookalikeAnswer> = { Celine: { kind: 'same' }, zoe: { kind: 'new', name: 'Zoe K' }, CELINE: { kind: 'cancel' } };
    const added = await createPlayers(league, 'Celine, zoe, CELINE, Ann', async (typed, like) => {
      asked.push(`${typed}/${like.name}`);
      return answers[typed];
    });
    expect(asked).toEqual(['Celine/Céline', 'zoe/Zoë', 'CELINE/Céline']);
    expect(added.existing).toEqual([celine]);
    expect(added.created.map((p) => p.name)).toEqual(['Zoe K', 'Ann']);
    expect(added.rejected).toEqual(['CELINE']);
    expect(added.problems).toEqual(['CELINE wasn’t added: Céline is already a player.']);
  });

  it('aren’t added without asking, and a name meant to tell them apart must really differ', async () => {
    expect((await createPlayers(league, 'Celine')).created).toEqual([]);
    const added = await createPlayers(league, 'Zoe', async () => ({ kind: 'new', name: 'zoë' }));
    expect(added.created).toEqual([]);
    expect(added.problems[0]).toMatch(/^zoë wasn’t added/);
    // Two lookalikes typed together: the second is asked about the first.
    const both = await createPlayers([], 'Rene, René', async () => ({ kind: 'same' }));
    expect(both.created.map((p) => p.name)).toEqual(['Rene']);
    // Even a new player called "Same".
    expect((await createPlayers(league, 'Zoe', async () => ({ kind: 'new', name: 'Same' }))).created.map((p) => p.name)).toEqual(['Same']);
  });

  it('add nothing at all if the person goes to another page while asked', async () => {
    let asked = 0;
    const added = await createPlayers(league, 'Wes, Celine, zoe, Vic', async () => (asked++, { kind: 'left' }));
    expect(asked).toBe(1);
    expect(added).toEqual({ created: [], existing: [], rejected: [], problems: [], left: true });
  });

  it('use whoever was added on another phone while a question was open', async () => {
    // Dan is added elsewhere while Céline is asked about, both before and after Dan's turn here.
    for (const text of ['Celine, Dan', 'Dan, Celine', 'Celine, dan, Celine M.']) {
      let now: Player[] = [...league];
      const dan = createPlayer(now, 'Dan');
      const added = await createPlayers(() => now, text, async (typed) => {
        now = [...league, dan];
        return typed === 'Celine' ? { kind: 'same' } : { kind: 'cancel' };
      });
      expect(added.created.map((p) => p.name)).toEqual(text.endsWith('M.') ? ['Celine M.'] : []);
      expect(added.existing).toContain(dan);
    }
    // A name given to tell them apart that someone else added meanwhile: that player.
    let now: Player[] = [...league];
    const other = createPlayer(now, 'Zoe K');
    const added = await createPlayers(() => now, 'zoe', async () => ((now = [...league, other]), { kind: 'new', name: 'zoe k' }));
    expect(added.created).toEqual([]);
    expect(added.existing).toEqual([other]);
  });
});

describe('howItDiffers', () => {
  it('says whether accents, capitals or both differ', () => {
    expect(howItDiffers('Celine', 'Céline')).toBe('its accents');
    expect(howItDiffers('CÉLINE', 'Céline')).toBe('its capitals');
    expect(howItDiffers(' CELINE ', 'Céline')).toBe('its accents and capitals');
  });
});

describe('names with accents typed in other capitals', () => {
  it('are asked about too: the same person, or someone else who needs another name', async () => {
    const celine = createPlayer([], 'Céline');
    const asked: string[] = [];
    const same = await createPlayers([celine], 'CÉLINE, céline', async (typed) => (asked.push(typed), { kind: 'same' }));
    expect(asked).toEqual(['CÉLINE', 'céline']);
    expect(same.existing).toEqual([celine]);
    expect(same.created).toEqual([]);
    const other = await createPlayers([celine], 'CÉLINE', async () => ({ kind: 'new', name: 'Céline B.' }));
    expect(other.created.map((p) => p.name)).toEqual(['Céline B.']);
    // The exact name is simply her, with nothing to ask.
    const exact = await createPlayers([celine], 'Céline', async () => {
      throw new Error('asked');
    });
    expect(exact.existing).toEqual([celine]);
  });

  it('but a name without accents in other capitals is simply them', () => {
    const ann = createPlayer([], 'Ann');
    expect(lookalike([ann], 'ANN')).toBeUndefined();
    expect(namedAs([ann], ' ann ')).toBe(ann);
    expect(lookalike([ann], 'Ánn')).toBe(ann);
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

describe('a double tap on Add', () => {
  it('ignores the second tap, with the box emptied by the first, but not a later empty Add', () => {
    expect(secondTap('', 5000, 5400)).toBe(true);
    expect(secondTap(' , ', 5000, 5400)).toBe(true);
    expect(secondTap('Ann', 5000, 5400)).toBe(false);
    expect(secondTap('', 5000, 7000)).toBe(false);
    expect(secondTap('', 0, 7000)).toBe(false);
  });
});
