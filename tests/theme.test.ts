import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { THEMES } from '../src/ui/theme.ts';

const CSS = readFileSync(new URL('../src/styles.css', import.meta.url), 'utf8');

/** The theme variable that fills a CSS class. */
function fillVar(selector: string): string {
  const rule = CSS.slice(CSS.indexOf(`\n${selector} {`));
  return /fill: var\((--[\w-]+)\)/.exec(rule)![1]!;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

describe('the die', () => {
  it.each(THEMES)('has readable pips in $label', ({ vars }) => {
    const pip = luminance(vars[fillVar('.die-pip')]!);
    const face = luminance(vars[fillVar('.die-face')]!);
    const ratio = (Math.max(pip, face) + 0.05) / (Math.min(pip, face) + 0.05);
    expect(ratio).toBeGreaterThan(4.5);
  });
});
