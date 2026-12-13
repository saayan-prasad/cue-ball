import { expect, it } from 'vitest';
import { fingerSpread, openingZoom, stretched } from '../src/ui/zoom';

it('opens a bracket showing as much as fits, but never too small to read or bigger than full size', () => {
  expect(openingZoom(0.25)).toBe(0.5);
  expect(openingZoom(0.8)).toBe(0.8);
  expect(openingZoom(2)).toBe(1);
});

it('measures how far apart two fingers are, and the point between them', () => {
  expect(fingerSpread([{ x: 0, y: 0 }, { x: 30, y: 40 }])).toEqual({ distance: 50, middle: { x: 15, y: 20 } });
});

it('keeps the pinched point under the fingers as they spread and move', () => {
  // Zoomed to 0.5, bracket corner at (10, 100), fingers met 40 across and 60 down from it.
  const start = { from: 0.5, sheet: { x: 10, y: 100 }, held: { x: 40, y: 60 }, by: 1, to: { x: 50, y: 160 } };
  expect(stretched(start)).toEqual({ x: 0, y: 0, zoom: 0.5 });
  // Twice as far apart, and moved 5 right and 20 up: that point of the bracket is still under them.
  const { x, y, zoom } = stretched({ ...start, by: 2, to: { x: 55, y: 140 } });
  expect(zoom).toBe(1);
  expect({ x: 10 + x + 40 * 2, y: 100 + y + 60 * 2 }).toEqual({ x: 55, y: 140 });
});
