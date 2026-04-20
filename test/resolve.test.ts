import { describe, expect, it } from 'vitest';
import { champion, isConsistent, recordResult, resolve } from '../src/bracket/resolve';
import { fresh, names, playOut } from './helpers';

describe('resolve', () => {
  it('starts with only first-round matches ready', () => {
    const views = resolve(fresh(8));
    const ready = [...views.values()].filter((v) => v.state === 'ready').map((v) => v.match.id);
    expect(ready).toEqual(['W1-1', 'W1-2', 'W1-3', 'W1-4']);
    expect(views.get('W2-1')!.players).toEqual([undefined, undefined]);
  });

  it('sends players through byes on their own', () => {
    const views = resolve(fresh(6));
    expect(views.get('W1-1')).toMatchObject({ state: 'bye', winner: 'p1', loser: null });
    // p1 waits in round 2 for the winner of p2 v p3.
    expect(views.get('W2-1')!.players).toEqual(['p1', undefined]);
    // A bye in the losers bracket too: the W1-1 "loser" is nobody.
    expect(views.get('L1-1')!.players).toEqual([null, undefined]);
  });

  it('moves the winner on and the loser down', () => {
    const b = recordResult(fresh(8), 'W1-1', 'p2');
    const views = resolve(b);
    expect(views.get('W1-1')).toMatchObject({ state: 'done', winner: 'p2', loser: 'p1' });
    expect(views.get('W2-1')!.players).toEqual(['p2', undefined]);
    expect(views.get('L1-1')!.players).toEqual(['p1', undefined]);
  });

  it('refuses matches that are not ready and players not in the match', () => {
    expect(() => recordResult(fresh(8), 'W2-1', 'p1')).toThrow(/not ready/);
    expect(() => recordResult(fresh(8), 'W1-1', 'p3')).toThrow(/not in this match/);
  });

  it('plays a whole tournament for every size, everyone losing at most twice', () => {
    for (let n = 2; n <= 20; n++) {
      const b = playOut(fresh(n));
      const views = resolve(b);
      expect(champion(views)).toBe('p1');
      expect([...views.values()].some((v) => v.state === 'ready' || v.state === 'waiting')).toBe(false);
      const losses = new Map<string, number>();
      for (const r of b.results) losses.set(r.loser, (losses.get(r.loser) ?? 0) + 1);
      for (const p of names(n)) expect(losses.get(p) ?? 0).toBe(p === 'p1' ? 0 : 2);
      expect(isConsistent(b)).toBe(true);
    }
  });

  it('skips the reset when the winners-bracket champion wins the final', () => {
    const views = resolve(playOut(fresh(4)));
    expect(views.get('GF1')!.winner).toBe('p1');
    expect(views.get('GF2')!.state).toBe('skipped');
  });

  it('plays the reset when the losers-bracket champion wins the final', () => {
    // p1 loses one early game to p2, then the lower number wins as usual.
    let b = recordResult(fresh(4), 'W1-1', 'p2');
    b = playOut(b);
    const views = resolve(b);
    expect(views.get('GF1')).toMatchObject({ winner: 'p1', loser: 'p2' });
    expect(views.get('GF2')).toMatchObject({ state: 'done', players: ['p2', 'p1'], winner: 'p1' });
    expect(champion(views)).toBe('p1');
  });

  it('has no champion until the end', () => {
    expect(champion(resolve(playOut(fresh(8), undefined, 5)))).toBeUndefined();
  });
});
