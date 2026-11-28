/**
 * WCAG contrast maths, so "legible" means a number rather than an opinion. `theme.test.ts`
 * holds every token pairing the kit renders to these ratios, in both schemes.
 */

/** WCAG AA for large text and non-text UI (icons, chart lines, focus rings). */
export const AA_LARGE = 3;

/** Parses `#rgb` / `#rrggbb` into 0–255 channels. Returns null for anything else. */
export function parseHex(hex: string): [number, number, number] | null {
  if (typeof hex !== 'string') return null;
  const raw = hex.trim().replace(/^#/, '');
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) return null;
  return [
    Number.parseInt(full.slice(0, 2), 16),
    Number.parseInt(full.slice(2, 4), 16),
    Number.parseInt(full.slice(4, 6), 16),
  ];
}

/** WCAG relative luminance. */
export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((channel) => {
    const s = channel / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio, 1 (identical) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * The ink to use on `background`, from a preference-ordered candidate list: the FIRST candidate
 * that clears the threshold (design intent first, legibility as the veto), else the
 * highest-contrast one.
 */
export function readableInk(background: string, candidates: readonly string[], threshold = AA_LARGE): string {
  if (candidates.length === 0) return '#000000';
  for (const candidate of candidates) {
    if (contrastRatio(background, candidate) >= threshold) return candidate;
  }
  return candidates.reduce((best, c) => (contrastRatio(background, c) > contrastRatio(background, best) ? c : best));
}
