import { describe, expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import { rebuild } from '../src/bracket/rebuild';
import { isConsistent, recordResult, resolve } from '../src/bracket/resolve';
import { names } from './helpers';

describe('rebuild', () => {
  it('keeps results whose games are still in the bracket', () => {
    const draw = names(8);
    let b = recordResult(buildBracket(draw), 'W1-1', 'p1');
    b = recordResult(b, 'W1-2', 'p4');
    // Swap p5 and p7: W1-1 and W1-2 are untouched.
    const rebuilt = rebuild(b, ['p1', 'p2', 'p3', 'p4', 'p7', 'p6', 'p5', 'p8'])!;
    expect(rebuilt.results.map((r) => [r.match, r.winner])).toEqual([
      ['W1-1', 'p1'],
      ['W1-2', 'p4'],
    ]);
    expect(resolve(rebuilt).get('W1-3')!.players).toEqual(['p7', 'p6']);
    expect(isConsistent(rebuilt)).toBe(true);
  });

  it('refuses a draw that would change a game already played', () => {
    const b = recordResult(buildBracket(names(8)), 'W1-1', 'p1');
    expect(rebuild(b, ['p1', 'p3', 'p2', 'p4', 'p5', 'p6', 'p7', 'p8'])).toBeUndefined();
  });

  it('keeps later rounds and the losers bracket too', () => {
    let b = buildBracket(names(4));
    for (const [m, w] of [['W1-1', 'p1'], ['W1-2', 'p3'], ['W2-1', 'p1'], ['L1-1', 'p2']] as const) {
      b = recordResult(b, m, w);
    }
    const rebuilt = rebuild(b, names(4))!;
    expect(rebuilt.results).toHaveLength(4);
    expect(resolve(rebuilt).get('L2-1')!.players).toEqual(['p2', 'p3']);
  });
});
