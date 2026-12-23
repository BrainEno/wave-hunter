/**
 * Atelier Press — Curated Theme Definitions (Paper, Nocturne Ink, Archival Sepia).
 *
 * Each theme defines complete semantic color tokens, surfaces, hairlines,
 * shadows, and status accents, and can be programmatically audited for WCAG 2.1
 * contrast compliance and serialized to CSS custom properties.
 */

import { ATELIER_PALETTE, checkWcagContrast, type ContrastAuditPair } from './palette';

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
    nameEn: 'Atelier Paper',
    nameZh: '印社棉纸',
    taglineEn: 'Warm archival cotton rag with letterpress charcoal and vermilion seal.',
    taglineZh: '温润典藏棉纸底色，配铅字炭黑与印泥朱红。',
    swatchPreview: [
      ATELIER_PALETTE.paper[100],
      '#FFFFFF',
      ATELIER_PALETTE.ink[900],
      ATELIER_PALETTE.vermilion[600],
    ],
    colors: {
      bg: '#FAF7F2',
      bgSubtle: '#F3EDE2',
      bgElevated: '#FFFFFF',
      surface: '#FFFFFF',
      surfaceHover: '#FBF8F3',
      surfaceSunken: '#F4EFE6',
      border: '#E2D8C8',
      borderStrong: '#C8B9A2',
      hairline: '#ECE4D6',
      text: '#171412',
      textSecondary: '#3F3933',
      muted: '#5E564E',
      textInverse: '#FDFBF8',
      accent: '#9A2A20',
      accentHover: '#7D2018',
      accentSoft: '#FBF0EE',
      accentBorder: '#E5B9B2',
      brass: '#7C5D22',
      brassSoft: '#F6EFE0',
      ok: '#1B613F',
      okSoft: '#E9F5EE',
      warn: '#784E0B',
      warnSoft: '#FAF1DC',
      danger: '#8B202E',
      dangerSoft: '#FBECEE',
      info: '#1E4978',
      infoSoft: '#EAF1F9',
    },
    shadowSm: '0 1px 2px rgba(23, 20, 18, 0.05), 0 1px 3px rgba(23, 20, 18, 0.03)',
    shadowMd: '0 4px 12px rgba(23, 20, 18, 0.06), 0 1px 3px rgba(23, 20, 18, 0.04)',
    shadowLg: '0 16px 40px rgba(23, 20, 18, 0.12), 0 4px 12px rgba(23, 20, 18, 0.06)',
  },
  ink: {
    id: 'ink',
    colorScheme: 'dark',
    nameEn: 'Nocturne Ink',
    nameZh: '夜灯松烟',
    taglineEn: 'Low-glare obsidian desk with ivory proof text and luminous terracotta.',
    taglineZh: '低眩光深夜书案底色，配象牙稿纸字色与暖陶红点缀。',
    swatchPreview: ['#121316', '#1B1D22', '#F2ECE3', '#E87B69'],
    colors: {
      bg: '#111215',
      bgSubtle: '#17191E',
      bgElevated: '#1D2026',
      surface: '#191B20',
      surfaceHover: '#22252C',
      surfaceSunken: '#14161A',
      border: '#2E323C',
      borderStrong: '#464C5A',
      hairline: '#242730',
      text: '#F3EEE6',
      textSecondary: '#D2C9BC',
      muted: '#A49B8E',
      textInverse: '#141210',
      accent: '#EB7E6C',
      accentHover: '#F39686',
      accentSoft: '#2E1E1C',
      accentBorder: '#693B34',
      brass: '#DFBF7E',
      brassSoft: '#2A2418',
      ok: '#5CC993',
      okSoft: '#162920',
      warn: '#E8B95B',
      warnSoft: '#2B2314',
      danger: '#F07A88',
      dangerSoft: '#2E191D',
      info: '#78B2EB',
      infoSoft: '#172330',
    },
    shadowSm: '0 1px 2px rgba(0, 0, 0, 0.35), 0 1px 3px rgba(0, 0, 0, 0.25)',
    shadowMd: '0 6px 18px rgba(0, 0, 0, 0.42), 0 2px 6px rgba(0, 0, 0, 0.28)',
    shadowLg: '0 20px 50px rgba(0, 0, 0, 0.6), 0 6px 16px rgba(0, 0, 0, 0.35)',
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
