import { expect, it } from 'vitest';
import { openingZoom } from '../src/ui/zoom';

it('opens a bracket showing as much as fits, but never too small to read or bigger than full size', () => {
  expect(openingZoom(0.25)).toBe(0.5);
  expect(openingZoom(0.8)).toBe(0.8);
  expect(openingZoom(2)).toBe(1);
});
