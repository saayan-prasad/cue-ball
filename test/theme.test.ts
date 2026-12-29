import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FAMILIES } from '../src/ui/theme';

describe('themes', () => {
  it('each have light and dark colours in the stylesheet', () => {
    const css = readFileSync('src/style.css', 'utf8');
    for (const { id } of FAMILIES) {
      if (id !== 'grey') expect(css).toContain(`[data-theme='${id}-light']`);
      expect(css).toContain(`[data-theme='${id}-dark']`);
    }
  });

  it('leave the big screen in the theme picked on the TV, light or dark', () => {
    const css = readFileSync('src/style.css', 'utf8');
    // No rule for the big screen may set its own colours: then its text would be
    // the theme's text colour on a background it wasn't chosen for.
    for (const [, rule] of css.matchAll(/big-screen[^{]*\{([^}]*)\}/g)) expect(rule).not.toMatch(/--|color|background/);
  });
});
