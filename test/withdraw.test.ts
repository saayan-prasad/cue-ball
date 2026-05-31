import { describe, expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import { canReturn, champion, recordResult, resolve, returnPlayer, stillIn, withdraw } from '../src/bracket/resolve';
import { standings } from '../src/bracket/standings';
import { names, playOut } from './helpers';

describe('withdrawing', () => {
  it('gives the withdrawn player’s games to their opponents', () => {
    const b = withdraw(buildBracket(names(4)), 'p2');
    const views = resolve(b);
    expect(views.get('W1-1')).toMatchObject({ state: 'forfeit', winner: 'p1', loser: 'p2' });
    // They drop into the losers bracket and forfeit there too.
    const final = playOut(b);
    const losers = resolve(final).get('L1-1')!;
    expect(losers).toMatchObject({ state: 'forfeit', loser: 'p2' });
    expect(champion(resolve(final))).toBe('p1');
    // Forfeits aren't games: no result is recorded for them.
    expect(final.results.some((r) => r.loser === 'p2' || r.winner === 'p2')).toBe(false);
  });

  it('places everyone, withdrawn players included, at the end', () => {
    const b = playOut(withdraw(buildBracket(names(6)), 'p3'));
    const list = standings(resolve(b))!;
    expect(list.flatMap((s) => s.players).sort()).toEqual(names(6).sort());
  });

  it('lists who is still in', () => {
    let b = buildBracket(names(4));
    b = recordResult(b, 'W1-1', 'p1');
    b = recordResult(b, 'W1-2', 'p3');
    b = recordResult(b, 'L1-1', 'p2');
    expect(stillIn(b, names(4))).toEqual(['p1', 'p2', 'p3']);
    expect(stillIn(withdraw(b, 'p3'), names(4))).toEqual(['p1', 'p2']);
    expect(stillIn(playOut(b), names(4))).toEqual([]);
  });

  it('takes a withdrawal back until a game depends on it', () => {
    const b = withdraw(buildBracket(names(4)), 'p2');
    expect(canReturn(b, 'p2')).toBe(true);
    expect(resolve(returnPlayer(b, 'p2')).get('W1-1')!.state).toBe('ready');
    // p1 went through on the forfeit and has played their next game.
    const later = recordResult(recordResult(b, 'W1-2', 'p3'), 'W2-1', 'p1');
    expect(canReturn(later, 'p2')).toBe(false);
  });
});
