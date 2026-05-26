import { describe, expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import { addToLosers, addToWinners } from '../src/bracket/late';
import { recordResult, resolve } from '../src/bracket/resolve';
import { names, playOut } from './helpers';

describe('addToWinners', () => {
  it('plays whoever was waiting', () => {
    const added = addToWinners(buildBracket(names(5)), names(5), 'new')!;
    expect(added.draw).toEqual([...names(5), 'new']);
    expect(resolve(added.bracket).get('W1-3')!.players).toEqual(['p5', 'new']);
  });

  it('waits for round 2 when nobody else is waiting, keeping played games', () => {
    let b = buildBracket(names(8));
    b = recordResult(b, 'W1-1', 'p1');
    b = recordResult(b, 'W1-2', 'p3');
    const added = addToWinners(b, names(8), 'new')!;
    expect(added.bracket.results).toHaveLength(2);
    const views = [...resolve(added.bracket).values()];
    expect(views.filter((v) => v.match.side === 'W' && v.match.round === 1)).toHaveLength(4);
    // The newcomer goes straight into round 2.
    const theirs = views.find((v) => v.match.slots.some((s) => 'seat' in s && s.seat === 'new'))!;
    expect(theirs.match.round).toBe(2);
  });

  it('joins round 2 after round 1, if round 2 has not started', () => {
    const b = playOut(buildBracket(names(4)), undefined, 2);
    const added = addToWinners(b, names(4), 'new')!;
    expect(resolve(added.bracket).get('W2-1')!.players).toEqual(['new', 'p1']);
  });

  it('gives up once a game it would change has been played', () => {
    // 4 players: both first-round games and the winners final are played.
    const b = playOut(buildBracket(names(4)), undefined, 3);
    expect(resolve(b).get('W2-1')!.state).toBe('done');
    expect(addToWinners(b, names(4), 'new')).toBeUndefined();
  });

  it('gives up when the player who waited has already played', () => {
    let b = buildBracket(names(5));
    b = recordResult(b, 'W1-1', 'p1');
    b = recordResult(b, 'W2-1', 'p1');
    expect(addToWinners(b, names(5), 'new')).toBeUndefined();
  });

  it('refuses someone already playing', () => {
    expect(() => addToWinners(buildBracket(names(4)), names(4), 'p1')).toThrow();
  });
});

describe('addToLosers', () => {
  it('joins the first-round losers while their games are unplayed', () => {
    const added = addToLosers(buildBracket(names(8)), names(8), 'new')!;
    expect(added.lateLosers).toEqual([{ player: 'new', round: 1 }]);
    const theirs = [...resolve(added.bracket).values()].find((v) =>
      v.match.slots.some((s) => 'seat' in s && s.seat === 'new'),
    )!;
    expect(theirs.match.side).toBe('L');
  });

  it('comes in later once the early losers-bracket games are played', () => {
    // Play the first 6 games: all of round 1, both losers round 1 games.
    let b = buildBracket(names(8));
    for (const [m, w] of [
      ['W1-1', 'p1'], ['W1-2', 'p3'], ['W1-3', 'p5'], ['W1-4', 'p7'], ['L1-1', 'p2'], ['L1-2', 'p6'],
    ] as const) b = recordResult(b, m, w);
    const added = addToLosers(b, names(8), 'new')!;
    expect(added.bracket.results).toHaveLength(6);
    const theirs = [...resolve(added.bracket).values()].find((v) =>
      v.match.slots.some((s) => 'seat' in s && s.seat === 'new'),
    )!;
    // They wait out losers round 1 (already played) and join after it.
    expect(theirs.match.side).toBe('L');
    expect(theirs.match.round).toBeGreaterThan(1);
    expect(theirs.state).not.toBe('done');
  });

  it('lets the tournament be played to the end with everyone losing twice', () => {
    let b = playOut(buildBracket(names(6)), undefined, 4);
    const added = addToLosers(b, names(6), 'p7')!;
    b = playOut(added.bracket);
    const losses = new Map<string, number>();
    for (const r of b.results) losses.set(r.loser, (losses.get(r.loser) ?? 0) + 1);
    // The late player starts with one loss, so they go out after one more.
    expect(losses.get('p7')).toBe(1);
    for (const p of names(6).slice(1)) expect(losses.get(p)).toBe(2);
  });

  it('refuses someone already playing', () => {
    expect(() => addToLosers(buildBracket(names(4)), names(4), 'p2')).toThrow();
  });
});

describe('late players together', () => {
  it('keeps losers-bracket arrivals when another player joins the winners bracket', () => {
    const lb = addToLosers(buildBracket(names(6)), names(6), 'late1')!;
    const wb = addToWinners(lb.bracket, names(6), 'late2', lb.lateLosers)!;
    const seats = wb.bracket.matches.flatMap((m) => m.slots).flatMap((s) => ('seat' in s ? [s.seat] : []));
    expect(seats).toContain('late1');
    expect(seats).toContain('late2');
  });
});
