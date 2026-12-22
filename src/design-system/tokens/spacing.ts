/**
 * Atelier Press — Spacing Rhythm, Radii, Elevation, Z-Index & Motion Tokens.
 *
 * Uses a disciplined 4px/8px baseline grid with distinct comfortable and
 * compact density scales so writers can choose airy editorial reading or
 * high-density research screening.
 */

export const SPACING_SCALE = {
  xxs: '4px',
  xs: '8px',
  sm: '12px',
  md: '16px',
  lg: '24px',
  xl: '32px',
  xxl: '48px',
} as const;

export const RADII_SCALE = {
  xs: '4px',
  sm: '6px',
  md: '10px',
  lg: '14px',
  xl: '20px',
  pill: '999px',
} as const;

export const Z_INDEX_LAYERS = {
  base: 1,
  stickyNav: 20,
  header: 30,
  dropdown: 40,
  drawerBackdrop: 60,
  drawerPanel: 65,
  modalBackdrop: 80,
  modalPanel: 85,
  toastStack: 100,
} as const;

export const MOTION_TOKENS = {
  durationFast: '130ms',
  durationNormal: '210ms',
  durationSlow: '340ms',
  easingStandard: 'cubic-bezier(0.22, 1, 0.36, 1)',
  easingSnappy: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
} as const;

export const CONTAINER_WIDTHS = {
  shellMax: '1440px',
  readingProseMax: '72ch',
  sidebarWidth: '248px',
} as const;
