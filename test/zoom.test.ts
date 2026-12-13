import { expect, it } from 'vitest';
import { fingerSpread, openingZoom } from '../src/ui/zoom';

it('opens a bracket showing as much as fits, but never too small to read or bigger than full size', () => {
  expect(openingZoom(0.25)).toBe(0.5);
  expect(openingZoom(0.8)).toBe(0.8);
  expect(openingZoom(2)).toBe(1);
});

it('measures how far apart two fingers are, and the point between them', () => {
  expect(fingerSpread([{ x: 0, y: 0 }, { x: 30, y: 40 }])).toEqual({ distance: 50, middle: { x: 15, y: 20 } });
});
