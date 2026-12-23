/**
 * React Theme Context & DOM Attribute Synchronizer for Atelier Press.
 *
 * Applies `data-theme`, `data-density`, `data-motion`, `color-scheme`, and
 * semantic CSS custom properties onto `document.documentElement` on mount and
 * on every user preference change.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  ATELIER_THEMES,
  themeToCssVariables,
  type ThemeDefinition,
  type ThemeId,
} from '../tokens/themes';
import { loadDesignPreferences, persistDesignPreferences } from './storage';
import {
  DEFAULT_DESIGN_PREFERENCES,
  type DensityMode,
  type DesignPreferences,
  type MotionPreference,
} from './types';

export interface ThemeContextValue {
  readonly preferences: DesignPreferences;
  readonly themeDefinition: ThemeDefinition;
  readonly setTheme: (theme: ThemeId) => void;
  readonly setDensity: (density: DensityMode) => void;
  readonly setMotion: (motion: MotionPreference) => void;
  readonly setShowOverviewStrip: (show: boolean) => void;
  readonly cycleTheme: () => void;
  readonly resetPreferences: () => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyPreferencesToDocument(preferences: DesignPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const themeDef = ATELIER_THEMES[preferences.theme];
  root.setAttribute('data-theme', preferences.theme);
  root.setAttribute('data-density', preferences.density);
  root.setAttribute('data-motion', preferences.motion);
  root.style.colorScheme = themeDef.colorScheme;

  const vars = themeToCssVariables(themeDef);
  for (const [key, value] of Object.entries(vars)) {
    root.style.setProperty(key, value);
  }
}

export function ThemeProvider({ children }: { readonly children: ReactNode }): React.ReactElement {
  const [preferences, setPreferences] = useState<DesignPreferences>(() => loadDesignPreferences());

  useEffect(() => {
    applyPreferencesToDocument(preferences);
    persistDesignPreferences(preferences);
  }, [preferences]);

  const setTheme = useCallback((theme: ThemeId) => {
    setPreferences((prev) => ({ ...prev, theme }));
  }, []);

  const setDensity = useCallback((density: DensityMode) => {
    setPreferences((prev) => ({ ...prev, density }));
  }, []);

  const setMotion = useCallback((motion: MotionPreference) => {
    setPreferences((prev) => ({ ...prev, motion }));
  }, []);

  const setShowOverviewStrip = useCallback((showOverviewStrip: boolean) => {
    setPreferences((prev) => ({ ...prev, showOverviewStrip }));
  }, []);

  const cycleTheme = useCallback(() => {
    setPreferences((prev) => {
      const next: ThemeId =
        prev.theme === 'paper' ? 'ink' : prev.theme === 'ink' ? 'sepia' : 'paper';
      return { ...prev, theme: next };
    });
  }, []);

  const resetPreferences = useCallback(() => {
    setPreferences(DEFAULT_DESIGN_PREFERENCES);
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preferences,
      themeDefinition: ATELIER_THEMES[preferences.theme],
      setTheme,
      setDensity,
      setMotion,
      setShowOverviewStrip,
      cycleTheme,
      resetPreferences,
    }),
    [
      preferences,
      setTheme,
      setDensity,
      setMotion,
      setShowOverviewStrip,
      cycleTheme,
      resetPreferences,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

/** Access Atelier Press theme & visual density preferences. */
export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (ctx === null) {
    throw new Error('useTheme() must be called inside <ThemeProvider>.');
  }
  return ctx;
}
