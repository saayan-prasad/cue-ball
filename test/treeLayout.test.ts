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

describe('layoutTree with someone waiting', () => {
  // The case from a real test: nine players, so one waits in round 1 and one in round 2.
  const { matches } = buildBracket(names(9));
  const w = matches.filter((m) => m.side === 'W');
  const spots = layoutTree(w);

  it('feeds the top spot from above and the bottom spot from below', () => {
    for (const m of w) {
      const [a, b] = m.slots.map((s) => ('winnerOf' in s ? spots.get(s.winnerOf) : undefined));
      if (a && b) expect(a.row).toBeLessThan(b.row);
    }
  });

  it('never runs a line behind a card', () => {
    for (const m of w) {
      const to = spots.get(m.id)!;
      for (const s of m.slots) {
        if (!('winnerOf' in s)) continue;
        const from = spots.get(s.winnerOf)!;
        // A line leaves at its feeder's row; nothing may sit there in the columns it passes.
        for (const other of w) {
          const at = spots.get(other.id)!;
          if (at.column > from.column && at.column < to.column) expect(Math.abs(at.row - from.row)).toBeGreaterThanOrEqual(1);
        }
      }
    }
  });
});

describe('treeRows for every size', () => {
  it('never crosses lines or hides them behind cards', () => {
    for (let n = 2; n <= 40; n++) {
      const all = buildBracket(names(n)).matches;
      for (const side of ['W', 'L']) {
        const own = all.filter((m) => m.side === side);
        const spots = layoutTree(own);
        for (const m of own) {
          const to = spots.get(m.id)!;
          const feeders = m.slots.flatMap((s) => ('winnerOf' in s && spots.has(s.winnerOf) ? [spots.get(s.winnerOf)!] : []));
          if (feeders.length === 2) expect(feeders[0].row, `${n} ${m.id}`).toBeLessThan(feeders[1].row);
          for (const from of feeders) {
            for (const other of own) {
              const at = spots.get(other.id)!;
              if (at.column > from.column && at.column < to.column) {
                expect(Math.abs(at.row - from.row), `${n} ${m.id}`).toBeGreaterThanOrEqual(1);
              }
            }
          }
        }
      }
    }
  });
});
