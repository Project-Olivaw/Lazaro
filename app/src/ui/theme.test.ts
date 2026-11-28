import { describe, expect, it } from 'vitest';

import { contrastRatio } from './contrast';
import { darkTheme, lightTheme, type Theme } from './theme';

/** Every text-on-surface (and line-on-surface) pairing the kit renders, in both schemes. */
function pairings(t: Theme): [string, string, string, number][] {
  const c = t.colors;
  return [
    ['text on bg', c.text, c.bg, 4.5],
    ['text on surface', c.text, c.surface, 4.5],
    ['text on surfaceAlt', c.text, c.surfaceAlt, 4.5],
    ['textMuted on surface', c.textMuted, c.surface, 4.5],
    ['textMuted on bg', c.textMuted, c.bg, 4.5],
    ['textFaint on surface', c.textFaint, c.surface, 3],
    ['textFaint on bg', c.textFaint, c.bg, 3],
    ['accentInk on accent (primary button)', c.accentInk, c.accent, 4.5],
    ['accentText on accentSoft', c.accentText, c.accentSoft, 4.5],
    ['accent on surface', c.accent, c.surface, 3],
    ['accent on bg', c.accent, c.bg, 3],
    ['live on surface', c.live, c.surface, 4.5],
    ['live on liveSoft', c.live, c.liveSoft, 4.5],
    ['good on goodSoft', c.good, c.goodSoft, 4.5],
    ['warn on warnSoft', c.warn, c.warnSoft, 4.5],
    ['bad on badSoft', c.bad, c.badSoft, 4.5],
    ['good on surface', c.good, c.surface, 4.5],
    ['warn on surface', c.warn, c.surface, 4.5],
    ['bad on surface', c.bad, c.surface, 4.5],
    ['textInverse on text (inverse chip)', c.textInverse, c.text, 4.5],
    ['stopInk on stop', c.stopInk, c.stop, 4.5],
    ['twinBody on surface', c.twinBody, c.surface, 4.5],
    ['twinArm on twinArmFill', c.twinArm, c.twinArmFill, 3],
    ['twinJoint on surface', c.twinJoint, c.surface, 3],
    ['twinGround on surface', c.twinGround, c.surface, 1.5],
  ];
}

describe('theme contrast (WCAG)', () => {
  for (const theme of [darkTheme, lightTheme]) {
    describe(theme.scheme, () => {
      for (const [name, fg, bg, min] of pairings(theme)) {
        it(`${name} ≥ ${min}:1`, () => {
          expect(contrastRatio(fg, bg)).toBeGreaterThanOrEqual(min);
        });
      }
    });
  }

  it('both schemes expose the same token keys', () => {
    expect(Object.keys(darkTheme.colors).sort()).toEqual(Object.keys(lightTheme.colors).sort());
  });

  it('is its own identity: none of the reference app’s signature colours', () => {
    const all = JSON.stringify([darkTheme.palette]).toUpperCase();
    for (const borrowed of ['#F2B544', '#7CF3FF', '#0D0E12']) expect(all).not.toContain(borrowed);
  });
});
