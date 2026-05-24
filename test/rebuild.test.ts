import { describe, expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import { rebuild, mixDraw, notYetPlayed } from '../src/bracket/rebuild';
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

describe('mixDraw', () => {
  it('only moves players who have not played', () => {
    const draw = names(8);
    let b = recordResult(buildBracket(draw), 'W1-1', 'p1');
    b = recordResult(b, 'W1-3', 'p5');
    expect(notYetPlayed(b, draw)).toEqual(['p3', 'p4', 'p7', 'p8']);
    for (let i = 0; i < 20; i++) {
      const mixed = mixDraw(b, draw)!;
      expect([mixed.draw[0], mixed.draw[1], mixed.draw[4], mixed.draw[5]]).toEqual(['p1', 'p2', 'p5', 'p6']);
      expect(mixed.bracket.results).toHaveLength(2);
    }
  });

  it('includes the player waiting for round 2', () => {
    expect(notYetPlayed(buildBracket(names(5)), names(5))).toEqual(names(5));
  });

  it('has nothing to mix once everyone has played', () => {
    let b = buildBracket(names(4));
    b = recordResult(b, 'W1-1', 'p1');
    b = recordResult(b, 'W1-2', 'p3');
    expect(mixDraw(b, names(4))).toBeUndefined();
  });

  it('leaves the waiting player alone once they have played', () => {
    // p5 waited in round 1 and has played W2-1 against p1.
    let b = buildBracket(names(5));
    b = recordResult(b, 'W1-1', 'p1');
    b = recordResult(b, 'W2-1', 'p1');
    expect(notYetPlayed(b, names(5))).toEqual(['p3', 'p4']);
    const mixed = mixDraw(b, names(5))!;
    expect(mixed.draw).toEqual(['p1', 'p2', 'p4', 'p3', 'p5']);
    expect(mixed.bracket.results).toHaveLength(2);
  });
});
