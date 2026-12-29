import { describe, expect, it } from 'vitest';
import { joinedInto, joinPlayers, separatePlayer } from '../src/join';
import { createPlayer, createPlayers, inLeague, keptIds, playerNames, type Player } from '../src/players';
import { computeKillerRatings, computeRatings } from '../src/ratings';
import { createKiller } from '../src/killer';
import { createTournament } from '../src/tournament';
import { playOut } from './helpers';

const person = (name: string, id: string): Player => ({ ...createPlayer([], name), id });

describe('joining two players into one', () => {
  const celine = person('Céline', 'p1');
  const celineM = person('Celine M.', 'p2');
  const dan = person('Dan', 'p3');
  const eve = person('Eve', 'p4');
  const league = [celine, celineM, dan, eve];

  it('counts the joined player as the other, under the other’s name, and leaves them out of the lists', () => {
    const joined = joinPlayers(league, [], celineM, celine);
    expect(joined.joinedTo).toBe('p1');
    const after = league.map((p) => (p.id === joined.id ? joined : p));
    expect(keptIds(after)('p2')).toBe('p1');
    expect(keptIds(after)('p3')).toBe('p3');
    expect(playerNames(after).get('p2')).toBe('Céline');
    expect(inLeague(after).map((p) => p.name)).toEqual(['Céline', 'Dan', 'Eve']);
    expect(joinedInto(after, celine)).toEqual([joined]);
    // Undone, they're their own player again.
    expect(separatePlayer(joined)).toEqual(celineM);
  });

  it('brings along anyone joined into the player before, and joins into whoever the other counts as', () => {
    const eveIn = joinPlayers(league, [], eve, celineM);
    let now = league.map((p) => (p.id === eve.id ? eveIn : p));
    const mIn = joinPlayers(now, [], celineM, celine);
    now = now.map((p) => (p.id === celineM.id ? mIn : p));
    expect(keptIds(now)('p4')).toBe('p1');
    expect(playerNames(now).get('p4')).toBe('Céline');
    // Dan into Eve is Dan into Céline.
    expect(joinPlayers(now, [], dan, eveIn).joinedTo).toBe('p1');
    expect(() => joinPlayers(now, [], celine, eveIn)).toThrow('already one player');
    expect(() => joinPlayers(now, [], mIn, dan)).toThrow('already joined');
  });

  it('is refused when they played in the same tournament or game of Killer', () => {
    const night = createTournament('Tuesday 8 December 2026', ['p1', 'p2', 'p3']);
    expect(() => joinPlayers(league, [night], celineM, celine)).toThrow('Celine M. and Céline both played in Tuesday 8 December 2026, so they can’t be the same person.');
    const killer = createKiller('Killer', ['p3', 'p4']);
    expect(() => joinPlayers(league, [killer], eve, dan)).toThrow('both played in Killer');
    // Through someone joined in before, too.
    const eveIn = joinPlayers(league, [], eve, celineM);
    const now = league.map((p) => (p.id === eve.id ? eveIn : p));
    expect(() => joinPlayers(now, [killer], dan, celineM)).toThrow('Dan and Celine M. both played in Killer');
    expect(joinPlayers(league, [night], eve, dan).joinedTo).toBe('p3');
  });

  it('puts their ratings together, as one player’s games', () => {
    const a = createTournament('a', ['p1', 'p3']);
    const b = createTournament('b', ['p2', 'p3']);
    const done = [a, b].map((t) => ({ ...t, bracket: playOut(t.bracket, (v) => v.players.find((p) => p !== 'p3')!), locked: true }));
    expect(computeRatings(done).get('p1')!.games).toBe(2);
    const joined = league.map((p) => (p.id === 'p2' ? joinPlayers(league, done, celineM, celine) : p));
    const together = computeRatings(done, undefined, keptIds(joined));
    expect(together.get('p1')!.games).toBe(4);
    expect(together.has('p2')).toBe(false);
    expect(computeKillerRatings([], undefined, keptIds(joined)).size).toBe(0);
  });

  it('makes typing a joined player’s name mean the player they were joined into', async () => {
    const joined = league.map((p) => (p.id === 'p2' ? joinPlayers(league, [], celineM, celine) : p));
    const added = await createPlayers(joined, 'celine m.');
    expect(added.existing).toEqual([celine]);
    expect(added.created).toEqual([]);
  });
});
