import { describe, expect, it } from 'vitest';
import { createKiller, finishingOrder, killerStandings, livesProblem, play, shoot, undoShot, type Shot } from '../src/killer';
import { finish, isFinished } from '../src/lock';
import type { KillerTournament } from '../src/tournament';

const three = ['a', 'b', 'c'];

describe('killer', () => {
  it('starts with everyone on full lives and the first player to shoot', () => {
    const state = play(three, 3, []);
    expect([...state.lives.values()]).toEqual([3, 3, 3]);
    expect(state.turn).toBe('a');
    expect(state.round).toBe(1);
    expect(state.winner).toBeUndefined();
  });

  it('keeps, loses and gains lives, with no most', () => {
    const state = play(three, 3, ['gain', 'lose', 'keep', 'gain']);
    expect(Object.fromEntries(state.lives)).toEqual({ a: 5, b: 2, c: 3 });
    expect(state.turn).toBe('b');
  });

  it('goes round in the same order, a new round each time it comes back to the top', () => {
    const state = play(three, 3, ['keep', 'keep', 'keep', 'keep']);
    expect(state.turns.map((t) => [t.player, t.round])).toEqual([
      ['a', 1],
      ['b', 1],
      ['c', 1],
      ['a', 2],
    ]);
    expect(state.round).toBe(2);
  });

  it('skips players who are out', () => {
    // b loses their only life in the first round.
    const state = play(three, 1, ['keep', 'lose', 'keep', 'keep']);
    expect(state.out).toEqual(['b']);
    expect(state.turns.map((t) => t.player)).toEqual(['a', 'b', 'c', 'a']);
    expect(state.turn).toBe('c');
  });

  it('ends when one player is left, and ignores anything after', () => {
    const shots: Shot[] = ['lose', 'keep', 'lose', 'keep', 'keep'];
    const state = play(three, 1, shots);
    expect(state.winner).toBe('b');
    expect(state.turn).toBeUndefined();
    expect(state.turns).toHaveLength(3);
    expect(state.out).toEqual(['a', 'c']);
  });

  it('places the winner first, then the others from the last out', () => {
    const state = play(three, 1, ['lose', 'keep', 'lose']);
    expect(killerStandings(state)).toEqual([
      { place: 1, players: ['b'] },
      { place: 2, players: ['c'] },
      { place: 3, players: ['a'] },
    ]);
    expect(finishingOrder(state)).toEqual(['b', 'c', 'a']);
  });

  it('has no places until someone has won', () => {
    expect(killerStandings(play(three, 3, ['lose']))).toBeUndefined();
  });

  it('always ends with everyone placed once, however the shots go', () => {
    let seed = 7;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // Lives are lost more often than gained, so every game ends well within
    // its shots; each is played through once (what comes after the end is ignored).
    const shot = (): Shot => {
      const r = random();
      return r < 0.5 ? 'lose' : r < 0.8 ? 'keep' : 'gain';
    };
    for (let game = 0; game < 50; game++) {
      const players = Array.from({ length: 2 + (game % 9) }, (_, i) => `p${i}`);
      const state = play(players, 3, Array.from({ length: 2000 }, shot));
      expect(state.winner).toBeDefined();
      expect(finishingOrder(state)!.slice().sort()).toEqual(players.slice().sort());
      expect(state.lives.get(state.winner!)!).toBeGreaterThan(0);
    }
  });

  it('can be finished and locked once someone has won', () => {
    const game: KillerTournament = { kind: 'killer', id: 'k', name: 'Killer', createdAt: 0, players: three, lives: 1, shots: ['lose', 'keep'] };
    expect(isFinished(game)).toBe(false);
    expect(() => finish(game)).toThrow();
    const over = { ...game, shots: [...game.shots, 'lose' as const] };
    expect(isFinished(over)).toBe(true);
    expect(finish(over, 5)).toMatchObject({ locked: true, finishedAt: 5, kind: 'killer' });
  });

  it('records shots in turn, refusing one made on an old copy', () => {
    let game = createKiller('Tuesday killer', three, 2, 0);
    expect(game).toMatchObject({ kind: 'killer', lives: 2, shots: [], players: three });
    game = shoot(game, 'lose', 0);
    game = shoot(game, 'gain', 1);
    expect(game.shots).toEqual(['lose', 'gain']);
    // A second phone that only saw one shot would put this on the wrong player.
    expect(() => shoot(game, 'keep', 1)).toThrow(/Someone else/);
    expect(undoShot(game, 2).shots).toEqual(['lose']);
    expect(() => undoShot(game, 1)).toThrow(/Someone else/);
    // Another phone took back the last shot first.
    const undone = undoShot(game, 2);
    expect(() => undoShot(undone, 2)).toThrow('That shot was already taken back on another phone.');
    expect(() => shoot(undone, 'keep', 2)).toThrow(/taken back on another phone/);
  });

  it('refuses shots once the game is over, and games no one can play', () => {
    let game = createKiller('x', ['a', 'b'], 1, 0);
    game = shoot(game, 'lose', 0);
    expect(() => shoot(game, 'keep', 1)).toThrow(/over/);
    expect(() => createKiller('x', ['a'])).toThrow();
    expect(() => createKiller('x', ['a', 'b'], 0)).toThrow();
  });
});

describe('lives each, as typed on New tournament', () => {
  it('must be a whole number from 1 to 20', () => {
    for (const ok of ['1', '3', ' 20 ']) expect(livesProblem(ok)).toBeNull();
    for (const bad of ['0', '21', '-3', '2.5', '', ' ', 'e']) expect(livesProblem(bad), bad).toBe('Lives each must be a whole number from 1 to 20.');
  });
});
