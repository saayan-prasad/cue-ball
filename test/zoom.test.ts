import { expect, it } from 'vitest';
import { clampZoom, fingerSpread, fitZoom, stretched } from '../src/ui/zoom';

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

it('fits a big bracket on a phone however small that is, and lets − go down to it', () => {
  // A 12-player bracket, 2000 px wide, on a phone with 378 px of room.
  const fit = fitZoom(378, 2000);
  expect(fit).toBeCloseTo(0.189);
  expect(clampZoom(0.1, fit)).toBe(fit);
  expect(clampZoom(0.2, fit)).toBe(0.2);
  // A small bracket: Fit makes it bigger, but − still stops at a quarter.
  expect(fitZoom(900, 300)).toBe(2);
  expect(clampZoom(0.1, 2)).toBe(0.25);
  expect(clampZoom(5, 0.5)).toBe(2);
  // Never shrinks to nothing.
  expect(fitZoom(10, 1e6)).toBeGreaterThan(0);
});
