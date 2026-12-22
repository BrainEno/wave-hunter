import { describe, expect, it } from 'vitest';
import { recoverDesignPreferencesFromStorage } from './storage';
import { DEFAULT_DESIGN_PREFERENCES } from './types';

describe('Design Preferences Structural Storage Recovery', () => {
  it('returns default preferences on null or empty string', () => {
    expect(recoverDesignPreferencesFromStorage(null)).toEqual({
      preferences: DEFAULT_DESIGN_PREFERENCES,
      recoveredFromCorruption: false,
    });
    expect(recoverDesignPreferencesFromStorage('   ')).toEqual({
      preferences: DEFAULT_DESIGN_PREFERENCES,
      recoveredFromCorruption: false,
    });
  });

  it('recovers valid versioned envelopes cleanly', () => {
    const raw = JSON.stringify({
      version: 1,
      savedAt: '2026-12-23T00:00:00Z',
      preferences: {
        theme: 'ink',
        density: 'compact',
        motion: 'reduced',
        showOverviewStrip: false,
      },
    });
    const res = recoverDesignPreferencesFromStorage(raw);
    expect(res.recoveredFromCorruption).toBe(false);
    expect(res.preferences).toEqual({
      theme: 'ink',
      density: 'compact',
      motion: 'reduced',
      showOverviewStrip: false,
    });
  });

  it('recovers gracefully from malformed JSON and invalid enum values', () => {
    const broken = recoverDesignPreferencesFromStorage('{not valid json');
    expect(broken.recoveredFromCorruption).toBe(true);
    expect(broken.preferences).toEqual(DEFAULT_DESIGN_PREFERENCES);

    const partial = recoverDesignPreferencesFromStorage(
      JSON.stringify({
        version: 1,
        preferences: {
          theme: 'neon-invalid',
          density: 'compact',
          motion: 'unknown-mode',
          showOverviewStrip: 'yes',
        },
      }),
    );
    expect(partial.recoveredFromCorruption).toBe(true);
    expect(partial.preferences).toEqual({
      theme: 'paper',
      density: 'compact',
      motion: 'system',
      showOverviewStrip: true,
    });
  });
});
