import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../src/ui/theme';

describe('themes', () => {
  it('each have light and dark colours in the stylesheet', () => {
    const css = readFileSync('src/style.css', 'utf8');
    for (const { id } of FAMILIES) {
      if (id !== 'grey') expect(css).toContain(`[data-theme='${id}-light']`);
      expect(css).toContain(`[data-theme='${id}-dark']`);
      expect(css).toContain(`[data-family='${id}'] body.big-screen`);
    }
  });
});
