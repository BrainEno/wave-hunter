/**
 * Atelier Press — W3C DTCG Token Exporter, CSS Variable Generator & WCAG Audit Reporter.
 *
 * Exports WaveHunter's complete design system tokens in W3C Design Tokens
 * Community Group JSON format, standalone CSS custom properties, and a
 * bilingual WCAG 2.1 contrast compliance Markdown report.
 */

import { CONTAINER_WIDTHS, MOTION_TOKENS, RADII_SCALE, SPACING_SCALE } from './spacing';
import {
  ATELIER_THEMES,
  auditThemeContrast,
  THEME_IDS,
  themeToCssVariables,
  type ThemeId,
} from './themes';
import { FONT_FAMILIES, TYPE_SCALE } from './typography';

export const DESIGN_TOKENS_SCHEMA = 'wavehunter-atelier-tokens/v1' as const;

export interface DtcgColorToken {
  readonly $type: 'color';
  readonly $value: string;
}

export interface AtelierTokensPackage {
  readonly schema: typeof DESIGN_TOKENS_SCHEMA;
  readonly designLanguage: 'Atelier Press';
  readonly generatedAt: string;
  readonly themes: Readonly<Record<ThemeId, Readonly<Record<string, DtcgColorToken>>>>;
  readonly typography: {
    readonly families: typeof FONT_FAMILIES;
    readonly scale: typeof TYPE_SCALE;
  };
  readonly spacing: typeof SPACING_SCALE;
  readonly radii: typeof RADII_SCALE;
  readonly motion: typeof MOTION_TOKENS;
  readonly containers: typeof CONTAINER_WIDTHS;
}

/** Build a deterministic W3C-style JSON token package covering all 3 Atelier Press themes. */
export function buildAtelierTokensPackage(generatedAt: string): AtelierTokensPackage {
  const buildThemeTokens = (id: ThemeId): Readonly<Record<string, DtcgColorToken>> => {
    const colors = ATELIER_THEMES[id].colors;
    const result: Record<string, DtcgColorToken> = {};
    for (const [key, value] of Object.entries(colors)) {
      result[key] = { $type: 'color', $value: value };
    }
    return result;
  };

  return {
    schema: DESIGN_TOKENS_SCHEMA,
    designLanguage: 'Atelier Press',
    generatedAt,
    themes: {
      paper: buildThemeTokens('paper'),
      ink: buildThemeTokens('ink'),
      sepia: buildThemeTokens('sepia'),
    },
    typography: {
      families: FONT_FAMILIES,
      scale: TYPE_SCALE,
    },
    spacing: SPACING_SCALE,
    radii: RADII_SCALE,
    motion: MOTION_TOKENS,
    containers: CONTAINER_WIDTHS,
  };
}

/** Serialize a single theme as standalone CSS custom properties. */
export function exportThemeCssBlock(themeId: ThemeId): string {
  const theme = ATELIER_THEMES[themeId];
  const vars = themeToCssVariables(theme);
  const lines: string[] = [
    `/* Atelier Press Theme: ${theme.nameEn} (${theme.nameZh}) */`,
    `:root[data-theme='${themeId}'] {`,
  ];
  for (const [prop, val] of Object.entries(vars)) {
    lines.push(`  ${prop}: ${val};`);
  }
  lines.push('}');
  return lines.join('\n');
}

/** Generate a complete WCAG 2.1 contrast audit Markdown report across all themes. */
export function exportWcagAuditMarkdown(locale: 'en' | 'zh-CN' = 'en'): string {
  const isZh = locale === 'zh-CN';
  const lines: string[] = [
    isZh
      ? '# Atelier Press 设计体系 — WCAG 2.1 对比度合规审计报告'
      : '# Atelier Press Design System — WCAG 2.1 Contrast Audit Report',
    '',
  ];

  for (const id of THEME_IDS) {
    const theme = ATELIER_THEMES[id];
    const pairs = auditThemeContrast(theme);
    lines.push(`## ${isZh ? theme.nameZh : theme.nameEn} (\`${id}\`)`);
    lines.push('');
    lines.push(
      isZh
        ? '| 语义配色对 | 前景色 | 背景色 | 对比度 | WCAG 等级 |'
        : '| Token Pair | Foreground | Background | Ratio | WCAG Level |',
    );
    lines.push('| --- | --- | --- | --- | --- |');
    for (const pair of pairs) {
      const level = pair.passesAaaNormal ? 'AAA' : pair.passesAaNormal ? 'AA' : 'FAIL';
      lines.push(
        `| ${pair.label} | \`${pair.foreground}\` | \`${pair.background}\` | ${pair.ratio.toFixed(2)}:1 | ${level} |`,
      );
    }
    lines.push('');
  }

  return lines.join('\n');
}
