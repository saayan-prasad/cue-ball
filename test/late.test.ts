import { describe, expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import { addToWinners } from '../src/bracket/late';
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
