import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEMES } from '../src/ui/theme';

describe('themes', () => {
  it('each have their colours in the stylesheet', () => {
    const css = readFileSync('src/style.css', 'utf8');
    for (const theme of THEMES) expect(css).toContain(`[data-theme='${theme.id}']`);
  });
});
