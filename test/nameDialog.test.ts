import { expect, it } from 'vitest';
import { matching } from '../src/ui/dialog';

it('narrows names down by any part of them, ignoring capitals and accents', () => {
  const names = ['Zoë', 'Ann', 'René', 'Irene K'];
  expect(matching(names, '')).toEqual(names);
  expect(matching(names, ' zoe ')).toEqual(['Zoë']);
  expect(matching(names, 'RENE')).toEqual(['René', 'Irene K']);
  expect(matching(names, 'zed')).toEqual([]);
});
