/**
 * Structurally validated localStorage persistence for WaveHunter's Design Preferences.
 *
 * Uses zero unsafe `as` casts and falls back gracefully on corrupt, partial, or
 * unknown storage values without ever throwing during boot.
 */

import type { ThemeId } from '../tokens/themes';
import {
  DEFAULT_DESIGN_PREFERENCES,
  DESIGN_PREFS_STORAGE_KEY,
  DESIGN_PREFS_VERSION,
  type DensityMode,
  type DesignPreferences,
  type DesignPreferencesEnvelope,
  type MotionPreference,
} from './types';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseThemeId(raw: unknown): ThemeId {
  if (raw === 'paper' || raw === 'ink' || raw === 'sepia') {
    return raw;
  }
  return DEFAULT_DESIGN_PREFERENCES.theme;
}

function parseDensityMode(raw: unknown): DensityMode {
  if (raw === 'comfortable' || raw === 'compact') {
    return raw;
  }
  return DEFAULT_DESIGN_PREFERENCES.density;
}

function parseMotionPreference(raw: unknown): MotionPreference {
  if (raw === 'system' || raw === 'reduced') {
    return raw;
  }
  return DEFAULT_DESIGN_PREFERENCES.motion;
}

/** Recover validated design preferences from an arbitrary raw JSON string. */
export function recoverDesignPreferencesFromStorage(rawJson: string | null): {
  readonly preferences: DesignPreferences;
  readonly recoveredFromCorruption: boolean;
} {
  if (rawJson === null || rawJson.trim() === '') {
    return { preferences: DEFAULT_DESIGN_PREFERENCES, recoveredFromCorruption: false };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { preferences: DEFAULT_DESIGN_PREFERENCES, recoveredFromCorruption: true };
  }

  if (!isRecord(parsed)) {
    return { preferences: DEFAULT_DESIGN_PREFERENCES, recoveredFromCorruption: true };
  }

  const candidate =
    parsed['version'] === DESIGN_PREFS_VERSION && isRecord(parsed['preferences'])
      ? parsed['preferences']
      : parsed;

  const theme = parseThemeId(candidate['theme']);
  const density = parseDensityMode(candidate['density']);
  const motion = parseMotionPreference(candidate['motion']);
  const showOverviewStrip =
    typeof candidate['showOverviewStrip'] === 'boolean'
      ? candidate['showOverviewStrip']
      : DEFAULT_DESIGN_PREFERENCES.showOverviewStrip;

  const hadInvalidField =
    (candidate['theme'] !== undefined &&
      candidate['theme'] !== 'paper' &&
      candidate['theme'] !== 'ink' &&
      candidate['theme'] !== 'sepia') ||
    (candidate['density'] !== undefined &&
      candidate['density'] !== 'comfortable' &&
      candidate['density'] !== 'compact') ||
    (candidate['motion'] !== undefined &&
      candidate['motion'] !== 'system' &&
      candidate['motion'] !== 'reduced');

  return {
    preferences: { theme, density, motion, showOverviewStrip },
    recoveredFromCorruption: hadInvalidField,
  };
}

/** Load design preferences from browser localStorage safely. */
export function loadDesignPreferences(): DesignPreferences {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return DEFAULT_DESIGN_PREFERENCES;
  }
  try {
    const raw = window.localStorage.getItem(DESIGN_PREFS_STORAGE_KEY);
    return recoverDesignPreferencesFromStorage(raw).preferences;
  } catch {
    return DEFAULT_DESIGN_PREFERENCES;
  }
}

/** Persist design preferences to browser localStorage safely. */
export function persistDesignPreferences(preferences: DesignPreferences): boolean {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return false;
  }
  try {
    const envelope: DesignPreferencesEnvelope = {
      version: DESIGN_PREFS_VERSION,
      savedAt: new Date().toISOString(),
      preferences,
    };
    window.localStorage.setItem(DESIGN_PREFS_STORAGE_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    return false;
  }
}
