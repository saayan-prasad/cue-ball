import { describe, expect, it } from 'vitest';
import { buildBracket } from '../src/bracket/build';
import { layoutTree, packFrom } from '../src/ui/treeLayout';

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

describe('packFrom', () => {
  it('brings later rounds together once the first ones are scrolled past', () => {
    const w = buildBracket(names(16)).matches.filter((m) => m.side === 'W');
    // Spread out, the semi-finals are four rows apart.
    expect(layoutTree(w).get('W3-2')!.row - layoutTree(w).get('W3-1')!.row).toBe(4);
    const packed = packFrom(w, 2);
    expect(packed.get('W3-1')).toEqual({ column: 2, row: 0 });
    expect(packed.get('W3-2')).toEqual({ column: 2, row: 1 });
    expect(packed.get('W4-1')).toEqual({ column: 3, row: 0.5 });
    // Rounds out of sight keep their places, and nothing changes from the first round.
    expect(packed.get('W1-1')).toEqual(layoutTree(w).get('W1-1'));
    expect(packFrom(w, 0)).toEqual(layoutTree(w));
  });

  it('never puts two cards on top of each other, or crosses lines, from any round', () => {
    for (let n = 2; n <= 40; n++) {
      const all = buildBracket(names(n)).matches;
      for (const side of ['W', 'L']) {
        const own = all.filter((m) => m.side === side);
        const columns = Math.max(...[...layoutTree(own).values()].map((s) => s.column)) + 1;
        for (let first = 1; first < columns; first++) {
          const spots = packFrom(own, first);
          const seen = own.filter((m) => spots.get(m.id)!.column >= first);
          for (const a of seen) {
            for (const b of seen) {
              const [p, q] = [spots.get(a.id)!, spots.get(b.id)!];
              if (a !== b && p.column === q.column) expect(Math.abs(p.row - q.row), `${n} ${side} ${first}`).toBeGreaterThanOrEqual(1);
            }
            const feeders = a.slots.flatMap((s) => ('winnerOf' in s && seen.some((m) => m.id === s.winnerOf) ? [spots.get(s.winnerOf)!] : []));
            if (feeders.length === 2) expect(feeders[0].row, `${n} ${a.id} ${first}`).toBeLessThan(feeders[1].row);
          }
        }
      }
    }
  });
});
