/**
 * Atelier Press — Color Palette & Programmatic WCAG 2.1 Contrast Engine.
 *
 * Defines WaveHunter's literary editorial color scales (Archival Paper,
 * Letterpress Ink, Vermilion Seal, Antique Brass, Forest Verified, Amber Proof,
 * Cobalt Reference) and provides deterministic WCAG 2.1 relative-luminance and
 * contrast-ratio auditing so every theme pair is mathematically verified.
 */

export interface RgbColor {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface ContrastAuditPair {
  readonly id: string;
  readonly label: string;
  readonly foreground: string;
  readonly background: string;
  readonly ratio: number;
  readonly passesAaNormal: boolean;
  readonly passesAaLarge: boolean;
  readonly passesAaaNormal: boolean;
}

/** Foundational editorial pigment scales inspired by fine letterpress & archival paper. */
export const ATELIER_PALETTE = {
  paper: {
    50: '#FDFBF8',
    100: '#FAF7F2',
    200: '#F3EDE2',
    300: '#E7DEC9',
    400: '#D6C9B2',
    500: '#B8A78E',
  },
  ink: {
    50: '#F5F3F0',
    100: '#E8E3DC',
    200: '#CFC8BE',
    300: '#A59E94',
    400: '#766F66',
    500: '#58514A',
    600: '#3D3732',
    700: '#2A2521',
    800: '#1D1A17',
    900: '#141210',
    950: '#0D0C0B',
  },
  vermilion: {
    50: '#FDF2F0',
    100: '#F9E1DC',
    200: '#F1BEB5',
    300: '#E48F80',
    400: '#D46452',
    500: '#B5382B',
    600: '#9A2A20',
    700: '#7D2018',
    800: '#601812',
    900: '#42100C',
  },
  brass: {
    50: '#FAF6EC',
    100: '#F3EAD4',
    200: '#E4D1A5',
    300: '#D2B576',
    400: '#BD974D',
    500: '#9B7630',
    600: '#7C5D22',
    700: '#5E4517',
  },
  forest: {
    50: '#EEF7F2',
    100: '#D9EDE2',
    200: '#B0D9C2',
    300: '#7BC09B',
    400: '#48A374',
    500: '#247A50',
    600: '#1B613F',
    700: '#13492E',
  },
  amber: {
    50: '#FCF6E8',
    100: '#F7E9C8',
    200: '#ECCF8E',
    300: '#DFB154',
    400: '#C48B22',
    500: '#966510',
    600: '#784E0B',
    700: '#5A3A07',
  },
  cobalt: {
    50: '#EFF4FA',
    100: '#DCE8F5',
    200: '#B7CFE9',
    300: '#84AFDA',
    400: '#4E86C2',
    500: '#2A5E96',
    600: '#1E4978',
    700: '#15365A',
  },
  crimson: {
    50: '#FDF1F2',
    100: '#FADEE1',
    200: '#F2B9BF',
    300: '#E58892',
    400: '#CF5664',
    500: '#A92B3B',
    600: '#8B202E',
    700: '#6C1722',
  },
} as const;

/** Parse a 3-digit or 6-digit hex color string into RGB channels (0–255). */
export function parseHexColor(hex: string): RgbColor {
  const cleaned = hex.trim().replace(/^#/, '');
  if (cleaned.length === 3 && /^[0-9a-fA-F]{3}$/.test(cleaned)) {
    const rHex = cleaned[0] ?? '0';
    const gHex = cleaned[1] ?? '0';
    const bHex = cleaned[2] ?? '0';
    return {
      r: parseInt(rHex + rHex, 16),
      g: parseInt(gHex + gHex, 16),
      b: parseInt(bHex + bHex, 16),
    };
  }
  if (cleaned.length === 6 && /^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return {
      r: parseInt(cleaned.slice(0, 2), 16),
      g: parseInt(cleaned.slice(2, 4), 16),
      b: parseInt(cleaned.slice(4, 6), 16),
    };
  }
  throw new Error(`Invalid hex color: "${hex}"`);
}

function linearizeChannel(channel255: number): number {
  const srgb = channel255 / 255;
  return srgb <= 0.04045 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

/** Compute WCAG 2.1 relative luminance (0.0 for pure black to 1.0 for pure white). */
export function computeRelativeLuminance(hex: string): number {
  const { r, g, b } = parseHexColor(hex);
  const rl = linearizeChannel(r);
  const gl = linearizeChannel(g);
  const bl = linearizeChannel(b);
  return 0.2126 * rl + 0.7152 * gl + 0.0722 * bl;
}

/** Compute WCAG 2.1 contrast ratio between two hex colors (1.0 to 21.0). */
export function computeContrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = computeRelativeLuminance(foregroundHex);
  const l2 = computeRelativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Math.round(((lighter + 0.05) / (darker + 0.05)) * 100) / 100;
}

/** Evaluate a foreground/background hex pair against WCAG 2.1 AA and AAA thresholds. */
export function checkWcagContrast(
  id: string,
  label: string,
  foreground: string,
  background: string,
): ContrastAuditPair {
  const ratio = computeContrastRatio(foreground, background);
  return {
    id,
    label,
    foreground,
    background,
    ratio,
    passesAaNormal: ratio >= 4.5,
    passesAaLarge: ratio >= 3.0,
    passesAaaNormal: ratio >= 7.0,
  };
}
