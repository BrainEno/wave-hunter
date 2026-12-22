/**
 * Theme & Visual Preferences Domain Types.
 */

import type { ThemeId } from '../tokens/themes';

export type DensityMode = 'comfortable' | 'compact';

export type MotionPreference = 'system' | 'reduced';

export interface DesignPreferences {
  readonly theme: ThemeId;
  readonly density: DensityMode;
  readonly motion: MotionPreference;
  readonly showOverviewStrip: boolean;
}

export interface DesignPreferencesEnvelope {
  readonly version: 1;
  readonly savedAt: string;
  readonly preferences: DesignPreferences;
}

export const DESIGN_PREFS_STORAGE_KEY = 'wavehunter.designPrefs.v1';
export const DESIGN_PREFS_VERSION = 1 as const;

export const DEFAULT_DESIGN_PREFERENCES: DesignPreferences = {
  theme: 'paper',
  density: 'comfortable',
  motion: 'system',
  showOverviewStrip: true,
};
