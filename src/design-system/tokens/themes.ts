/**
 * Atelier Press — Curated Theme Definitions (Paper, Nocturne Ink, Archival Sepia).
 *
 * Each theme defines complete semantic color tokens, surfaces, hairlines,
 * shadows, and status accents, and can be programmatically audited for WCAG 2.1
 * contrast compliance and serialized to CSS custom properties.
 */

import { checkWcagContrast, type ContrastAuditPair } from './palette';

export type ThemeId = 'paper' | 'ink' | 'sepia';

export const THEME_IDS: readonly ThemeId[] = ['paper', 'ink', 'sepia'] as const;

export interface ThemeSemanticColors {
  readonly bg: string;
  readonly bgSubtle: string;
  readonly bgElevated: string;
  readonly surface: string;
  readonly surfaceHover: string;
  readonly surfaceSunken: string;
  readonly border: string;
  readonly borderStrong: string;
  readonly hairline: string;
  readonly text: string;
  readonly textSecondary: string;
  readonly muted: string;
  readonly textInverse: string;
  readonly accent: string;
  readonly accentHover: string;
  readonly accentSoft: string;
  readonly accentBorder: string;
  readonly brass: string;
  readonly brassSoft: string;
  readonly ok: string;
  readonly okSoft: string;
  readonly warn: string;
  readonly warnSoft: string;
  readonly danger: string;
  readonly dangerSoft: string;
  readonly info: string;
  readonly infoSoft: string;
}

export interface ThemeDefinition {
  readonly id: ThemeId;
  readonly colorScheme: 'light' | 'dark';
  readonly nameEn: string;
  readonly nameZh: string;
  readonly taglineEn: string;
  readonly taglineZh: string;
  readonly swatchPreview: readonly [string, string, string, string];
  readonly colors: ThemeSemanticColors;
  readonly shadowSm: string;
  readonly shadowMd: string;
  readonly shadowLg: string;
}

export const ATELIER_THEMES: Readonly<Record<ThemeId, ThemeDefinition>> = {
  paper: {
    id: 'paper',
    colorScheme: 'light',
    nameEn: 'Swiss Light',
    nameZh: '瑞士浅色',
    taglineEn: 'Crisp gallery white canvas, high-contrast neutral ink, and Swiss vermilion accent.',
    taglineZh: '纯净现代画廊白底，配高对比中性炭黑与瑞士朱红强调色。',
    swatchPreview: ['#FAFAFA', '#FFFFFF', '#111111', '#C8261A'],
    colors: {
      bg: '#FAFAFA',
      bgSubtle: '#F2F2F4',
      bgElevated: '#FFFFFF',
      surface: '#FFFFFF',
      surfaceHover: '#F7F7F8',
      surfaceSunken: '#F2F2F4',
      border: '#E4E4E7',
      borderStrong: '#A1A1AA',
      hairline: '#EAEAEF',
      text: '#111111',
      textSecondary: '#4A4A50',
      muted: '#5F5F67',
      textInverse: '#FFFFFF',
      accent: '#C8261A',
      accentHover: '#A61E14',
      accentSoft: '#FDF2F0',
      accentBorder: '#F2B8B3',
      brass: '#73531C',
      brassSoft: '#F7F2E7',
      ok: '#15623A',
      okSoft: '#EDF7F1',
      warn: '#7A4F00',
      warnSoft: '#FEF6E6',
      danger: '#B31D14',
      dangerSoft: '#FDF0EE',
      info: '#1A4B8C',
      infoSoft: '#EEF4FC',
    },
    shadowSm: '0 1px 2px rgba(17, 17, 17, 0.04)',
    shadowMd: '0 2px 8px rgba(17, 17, 17, 0.06), 0 1px 2px rgba(17, 17, 17, 0.04)',
    shadowLg: '0 12px 32px rgba(17, 17, 17, 0.10), 0 2px 8px rgba(17, 17, 17, 0.05)',
  },
  ink: {
    id: 'ink',
    colorScheme: 'dark',
    nameEn: 'Swiss Dark',
    nameZh: '瑞士深色',
    taglineEn: 'Low-glare neutral charcoal with razor-sharp hairlines and luminous vermilion.',
    taglineZh: '低眩光中性深灰底色，配利落细线网格与明亮朱红信号色。',
    swatchPreview: ['#0F0F10', '#171719', '#F4F4F5', '#FF6B61'],
    colors: {
      bg: '#0F0F10',
      bgSubtle: '#161618',
      bgElevated: '#1C1C20',
      surface: '#171719',
      surfaceHover: '#202024',
      surfaceSunken: '#121214',
      border: '#2C2C31',
      borderStrong: '#52525B',
      hairline: '#232327',
      text: '#F4F4F5',
      textSecondary: '#B4B4BC',
      muted: '#94949D',
      textInverse: '#0F0F10',
      accent: '#FF6B61',
      accentHover: '#FF857D',
      accentSoft: '#291514',
      accentBorder: '#6E2B27',
      brass: '#E2C17D',
      brassSoft: '#262014',
      ok: '#6EE7A8',
      okSoft: '#11241A',
      warn: '#FCD34D',
      warnSoft: '#261E0A',
      danger: '#FF7B73',
      dangerSoft: '#291514',
      info: '#7CB7FF',
      infoSoft: '#132136',
    },
    shadowSm: '0 1px 2px rgba(0, 0, 0, 0.35)',
    shadowMd: '0 4px 14px rgba(0, 0, 0, 0.45), 0 1px 3px rgba(0, 0, 0, 0.3)',
    shadowLg: '0 16px 40px rgba(0, 0, 0, 0.6), 0 4px 12px rgba(0, 0, 0, 0.35)',
  },
  sepia: {
    id: 'sepia',
    colorScheme: 'light',
    nameEn: 'Archival Sepia',
    nameZh: '古籍清样',
    taglineEn: 'Sun-warmed galley proof parchment designed for long literary reading.',
    taglineZh: '温和护眼的古籍校样暖黄底色，适合长时间精读英文征稿启事。',
    swatchPreview: ['#F2E8D5', '#FBF5E8', '#261C14', '#84231B'],
    colors: {
      bg: '#F2E8D5',
      bgSubtle: '#E9DCC3',
      bgElevated: '#FBF5E8',
      surface: '#FBF5E8',
      surfaceHover: '#F6EEDC',
      surfaceSunken: '#ECE0C9',
      border: '#D5C3A3',
      borderStrong: '#B59E79',
      hairline: '#E2D3B8',
      text: '#231A13',
      textSecondary: '#443528',
      muted: '#5D4B3A',
      textInverse: '#FBF5E8',
      accent: '#84231B',
      accentHover: '#681912',
      accentSoft: '#F5E3DC',
      accentBorder: '#D4A599',
      brass: '#6F4F19',
      brassSoft: '#EFE3C6',
      ok: '#1A5A3A',
      okSoft: '#E2EFE4',
      warn: '#6E4509',
      warnSoft: '#F3E4BE',
      danger: '#821D29',
      dangerSoft: '#F6DFE2',
      info: '#1B436E',
      infoSoft: '#E2EAF2',
    },
    shadowSm: '0 1px 2px rgba(42, 31, 22, 0.07), 0 1px 3px rgba(42, 31, 22, 0.04)',
    shadowMd: '0 4px 12px rgba(42, 31, 22, 0.09), 0 1px 3px rgba(42, 31, 22, 0.05)',
    shadowLg: '0 16px 40px rgba(42, 31, 22, 0.16), 0 4px 12px rgba(42, 31, 22, 0.08)',
  },
};

/** Audit every critical foreground/background color pair in a theme for WCAG 2.1 compliance. */
export function auditThemeContrast(theme: ThemeDefinition): readonly ContrastAuditPair[] {
  const c = theme.colors;
  return [
    checkWcagContrast('text-on-bg', 'Primary ink on canvas', c.text, c.bg),
    checkWcagContrast('text-on-surface', 'Primary ink on card surface', c.text, c.surface),
    checkWcagContrast(
      'secondary-on-surface',
      'Secondary text on surface',
      c.textSecondary,
      c.surface,
    ),
    checkWcagContrast('muted-on-surface', 'Muted metadata on surface', c.muted, c.surface),
    checkWcagContrast('muted-on-bg', 'Muted metadata on canvas', c.muted, c.bg),
    checkWcagContrast('accent-on-surface', 'Vermilion accent on surface', c.accent, c.surface),
    checkWcagContrast('accent-on-soft', 'Vermilion accent on soft tint', c.accent, c.accentSoft),
    checkWcagContrast(
      'inverse-on-accent',
      'Inverse label on accent button',
      c.textInverse,
      c.accent,
    ),
    checkWcagContrast('ok-on-soft', 'Verified emerald on soft tint', c.ok, c.okSoft),
    checkWcagContrast('warn-on-soft', 'Caution amber on soft tint', c.warn, c.warnSoft),
    checkWcagContrast('danger-on-soft', 'Danger crimson on soft tint', c.danger, c.dangerSoft),
    checkWcagContrast('info-on-soft', 'Reference cobalt on soft tint', c.info, c.infoSoft),
  ];
}

/** Convert a ThemeDefinition into a map of CSS custom properties. */
export function themeToCssVariables(theme: ThemeDefinition): Readonly<Record<string, string>> {
  const c = theme.colors;
  return {
    '--bg': c.bg,
    '--bg-subtle': c.bgSubtle,
    '--bg-elevated': c.bgElevated,
    '--surface': c.surface,
    '--surface-hover': c.surfaceHover,
    '--surface-sunken': c.surfaceSunken,
    '--border': c.border,
    '--border-strong': c.borderStrong,
    '--hairline': c.hairline,
    '--text': c.text,
    '--text-secondary': c.textSecondary,
    '--muted': c.muted,
    '--text-inverse': c.textInverse,
    '--accent': c.accent,
    '--accent-hover': c.accentHover,
    '--accent-soft': c.accentSoft,
    '--accent-border': c.accentBorder,
    '--brass': c.brass,
    '--brass-soft': c.brassSoft,
    '--ok': c.ok,
    '--ok-soft': c.okSoft,
    '--warn': c.warn,
    '--warn-soft': c.warnSoft,
    '--danger': c.danger,
    '--danger-soft': c.dangerSoft,
    '--info': c.info,
    '--info-soft': c.infoSoft,
    '--shadow': theme.shadowSm,
    '--shadow-md': theme.shadowMd,
    '--shadow-lg': theme.shadowLg,
  };
}
