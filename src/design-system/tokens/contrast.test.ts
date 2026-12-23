import { describe, expect, it } from 'vitest';
import { computeContrastRatio, computeRelativeLuminance, parseHexColor } from './palette';
import { ATELIER_THEMES, auditThemeContrast, THEME_IDS, themeToCssVariables } from './themes';

describe('Atelier Press Design Tokens & WCAG 2.1 Contrast Audit', () => {
  it('parses 3-digit and 6-digit hex colors accurately', () => {
    expect(parseHexColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
    expect(parseHexColor('#000000')).toEqual({ r: 0, g: 0, b: 0 });
    expect(parseHexColor('#9A2A20')).toEqual({ r: 154, g: 42, b: 32 });
    expect(() => parseHexColor('not-a-color')).toThrow();
  });

  it('computes exact WCAG luminance and contrast extremes', () => {
    expect(computeRelativeLuminance('#000000')).toBe(0);
    expect(computeRelativeLuminance('#ffffff')).toBe(1);
    expect(computeContrastRatio('#000000', '#ffffff')).toBe(21);
    expect(computeContrastRatio('#777777', '#777777')).toBe(1);
  });

  it('passes WCAG 2.1 AA (>= 4.5:1) for every critical text pair in all three themes', () => {
    for (const id of THEME_IDS) {
      const theme = ATELIER_THEMES[id];
      const audit = auditThemeContrast(theme);
      expect(audit.length).toBeGreaterThanOrEqual(10);

      for (const pair of audit) {
        expect(
          pair.passesAaNormal,
          `Theme "${id}" pair "${pair.id}" (${pair.foreground} on ${pair.background}) has contrast ${pair.ratio}:1 (< 4.5:1)`,
        ).toBe(true);
      }
    }
  });

  it('serializes complete CSS custom properties for every theme', () => {
    for (const id of THEME_IDS) {
      const vars = themeToCssVariables(ATELIER_THEMES[id]);
      expect(vars['--bg']).toMatch(/^#/);
      expect(vars['--surface']).toMatch(/^#/);
      expect(vars['--text']).toMatch(/^#/);
      expect(vars['--accent']).toMatch(/^#/);
      expect(vars['--shadow']).toBeTruthy();
    }
  });
});
