import { describe, expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import { layoutTree } from '../src/ui/treeLayout';

const names = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);

describe('layoutTree', () => {
  it('centres each match between the two it comes from', () => {
    const w = buildBracket(names(8)).matches.filter((m) => m.side === 'W');
    const spots = layoutTree(w);
    expect(spots.get('W1-1')).toEqual({ column: 0, row: 0 });
    expect(spots.get('W1-4')).toEqual({ column: 0, row: 3 });
    expect(spots.get('W2-1')).toEqual({ column: 1, row: 0.5 });
    expect(spots.get('W2-2')).toEqual({ column: 1, row: 2.5 });
    expect(spots.get('W3-1')).toEqual({ column: 2, row: 1.5 });
  });

  it('never puts two cards on top of each other', () => {
    for (let n = 2; n <= 40; n++) {
      const { matches } = buildBracket(names(n));
      for (const side of ['W', 'L', 'F']) {
        const spots = [...layoutTree(matches.filter((m) => m.side === side)).values()];
        for (const a of spots) {
          for (const b of spots) {
            if (a !== b && a.column === b.column) expect(Math.abs(a.row - b.row)).toBeGreaterThanOrEqual(1);
          }
        }
      }
    }
  });
});
