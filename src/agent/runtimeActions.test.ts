import { describe, expect, it } from 'vitest';
import { loadDemoCatalog } from '../data/demoCatalog';
import type { NsdeployRuntime, RuntimeActionDefinition } from './runtimeContract';
import { registerWaveHunterActions } from './runtimeActions';

function makeRuntime(definitions: RuntimeActionDefinition[]): NsdeployRuntime {
  const trace = Object.assign(new EventTarget(), { events: [] as readonly unknown[] });
  return {
    engine: {
      top: null,
      onConsent: null,
      requestConsent: async () => 'decline',
      resetHistory: () => undefined,
      runTurn: async () => ({ text: '', turnId: 'test-turn' }),
      submitActions: async () => null,
    },
    trace,
    actions: {
      register: (definition) => {
        definitions.push(definition);
        return `https://wave-hunter.invalid/wave_hunter#${definition.name}`;
      },
    },
  };
}

describe('official runtime site-action registration adapter', () => {
  it('registers both typed deterministic catalog actions', () => {
    const catalog = loadDemoCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const definitions: RuntimeActionDefinition[] = [];
    const refs = registerWaveHunterActions(makeRuntime(definitions), catalog.value);
    expect(refs).toHaveLength(2);
    expect(definitions.map((definition) => definition.name)).toEqual([
      'search_opportunities',
      'get_opportunity',
    ]);
    expect(definitions.every((definition) => definition.effect === 'read')).toBe(true);
  });

  it('returns structured validation errors for rejected tool input', async () => {
    const catalog = loadDemoCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const definitions: RuntimeActionDefinition[] = [];
    registerWaveHunterActions(makeRuntime(definitions), catalog.value);
    const search = definitions.find((definition) => definition.name === 'search_opportunities');
    expect(search).toBeDefined();
    const result = await search?.execute({ search: '', genre: 'not-a-real-genre' });
    expect(result).toEqual({
      ok: false,
      errors: [
        {
          path: 'genre',
          message: expect.stringContaining('Expected one of'),
        },
      ],
    });
  });
});
