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

  it("have text that's easy to read: 4.5:1 for words, 3:1 for marks such as hearts and ✓", () => {
    const css = readFileSync('src/style.css', 'utf8');
    const themes = [...css.matchAll(/\[data-theme='([\w-]+)'\]\s*\{([^}]*)\}/g)];
    expect(themes.length).toBe(FAMILIES.length * 2);
    for (const [, name, body] of themes) {
      const vars = new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map(([, k, v]) => [k, v.trim()]));
      const colour = (k: string) => rgb(vars.get(k) ?? (k === 'on-danger' ? '#ffffff' : ''));
      const bar = colour('bar');
      // The current page's tab: a see-through pill over the bar.
      const [r, g, b, a] = vars.has('bar-active') ? rgba(vars.get('bar-active')!) : [255, 255, 255, 0.18];
      const pill = bar.map((c, i) => [r, g, b][i] * a + c * (1 - a));
      const pairs: [string, number[], number[], number][] = [
        ['text', colour('text'), colour('bg'), 4.5],
        ['text on accent-soft', colour('text'), colour('accent-soft'), 4.5],
        ['muted', colour('muted'), colour('bg'), 4.5],
        ['muted on surface', colour('muted'), colour('surface'), 4.5],
        ['accent', colour('accent'), colour('bg'), 4.5],
        ['accent on surface', colour('accent'), colour('surface'), 4.5],
        ['accent on accent-soft', colour('accent'), colour('accent-soft'), 4.5],
        ['accent-text on accent', colour('accent-text'), colour('accent'), 4.5],
        ['danger', colour('danger'), colour('bg'), 4.5],
        ['danger on surface', colour('danger'), colour('surface'), 4.5],
        ['hearts on accent-soft', colour('danger'), colour('accent-soft'), 3],
        ['− on danger', colour('on-danger'), colour('danger'), 3],
        ['bar-text', colour('bar-text'), bar, 4.5],
        ['bar-text on the current tab', colour('bar-text'), pill, 4.5],
      ];
      for (const [what, fg, bg, need] of pairs) expect(contrast(fg, bg), `${name}: ${what}`).toBeGreaterThanOrEqual(need);
    }
  });
});

function rgb(hex: string): number[] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function rgba(text: string): number[] {
  const [r, g, b, a] = text.match(/[\d.]+%?/g)!;
  return [Number(r), Number(g), Number(b), a.endsWith('%') ? parseFloat(a) / 100 : Number(a)];
}

/** WCAG's contrast ratio. */
function contrast(a: number[], b: number[]): number {
  const lum = (c: number[]) =>
    c.map((x) => x / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)).reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
