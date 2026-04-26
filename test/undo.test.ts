import { describe, expect, it } from 'vitest';
import { canUndo, recordResult, resolve, undoResult } from '../src/bracket/resolve';
import { fresh } from './helpers';

describe('undo', () => {
  it('undoes any result nothing later depends on, in any order', () => {
    let b = recordResult(fresh(8), 'W1-1', 'p1');
    b = recordResult(b, 'W1-2', 'p3');
    b = recordResult(b, 'W1-3', 'p5');
    expect(canUndo(b, 'W1-1')).toBe(true);
    b = undoResult(b, 'W1-1');
    expect(resolve(b).get('W1-1')!.state).toBe('ready');
    expect(resolve(b).get('W1-2')!.state).toBe('done');
  });

  it('refuses while a later game depends on it, then allows it once that is undone', () => {
    let b = recordResult(fresh(8), 'W1-1', 'p1');
    b = recordResult(b, 'W1-2', 'p3');
    b = recordResult(b, 'W2-1', 'p1');
    expect(canUndo(b, 'W1-1')).toBe(false);
    expect(canUndo(b, 'W1-2')).toBe(false);
    expect(() => undoResult(b, 'W1-1')).toThrow();
    b = undoResult(b, 'W2-1');
    expect(canUndo(b, 'W1-1')).toBe(true);
  });

  it('counts the losers bracket as depending on a result too', () => {
    let b = recordResult(fresh(8), 'W1-1', 'p1');
    b = recordResult(b, 'W1-2', 'p3');
    b = recordResult(b, 'L1-1', 'p2');
    expect(canUndo(b, 'W1-1')).toBe(false);
  });

  it('has nothing to undo for an unplayed match', () => {
    expect(canUndo(fresh(8), 'W1-1')).toBe(false);
  });
});
