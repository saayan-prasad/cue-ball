import { describe, expect, it } from 'vitest';
import { canUndo, recordClash, recordResult, resolve, undoClash, undoResult } from '../src/bracket/resolve';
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

describe('two phones at once', () => {
  const name = (id: string | undefined) => (id ? id.toUpperCase() : '?');

  it('says a result was already recorded, or undone, on another phone', () => {
    const start = fresh(8);
    expect(recordClash(start, 'W1-1', 'p1', name)).toBeUndefined();
    const done = recordResult(start, 'W1-1', 'p1');
    expect(recordClash(done, 'W1-1', 'p1', name)).toBe('P1’s win was already recorded on another phone.');
    expect(recordClash(done, 'W1-1', 'p2', name)).toBe('This game was already recorded on another phone: P1 won. If that’s wrong, undo it first.');
    expect(undoClash(done, 'W1-1')).toBeUndefined();
    expect(undoClash(start, 'W1-1')).toBe('This result was already undone on another phone.');
    // The next game was ready on this phone, but the result before it was undone elsewhere.
    let later = recordResult(done, 'W1-2', 'p3');
    expect(recordClash(later, 'W2-1', 'p1', name)).toBeUndefined();
    later = undoResult(later, 'W1-2');
    expect(recordClash(later, 'W2-1', 'p1', name)).toMatch(/undone on another phone/);
  });
});
