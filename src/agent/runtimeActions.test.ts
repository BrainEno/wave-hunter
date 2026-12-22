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
  it('registers catalog discovery actions and deterministic eligibility/scheduling adapters', () => {
    const catalog = loadDemoCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const definitions: RuntimeActionDefinition[] = [];
    const refs = registerWaveHunterActions(makeRuntime(definitions), catalog.value);
    expect(refs).toHaveLength(4);
    expect(definitions.map((definition) => definition.name)).toEqual([
      'search_opportunities',
      'get_opportunity',
      'check_eligibility',
      'plan_submission_schedule',
    ]);
    expect(definitions.every((definition) => definition.effect === 'read')).toBe(true);
    expect(definitions.every((definition) => definition.availability === 'local-only')).toBe(true);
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

  it('executes check_eligibility deterministically and rejects manuscript text keys', async () => {
    const catalog = loadDemoCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const definitions: RuntimeActionDefinition[] = [];
    registerWaveHunterActions(makeRuntime(definitions), catalog.value);
    const check = definitions.find((definition) => definition.name === 'check_eligibility');
    expect(check).toBeDefined();

    const validResult = (await check?.execute({
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: '2026-12-20T00:00:00.000Z',
      author: {
        genre: 'fiction',
        language: 'en',
        wordCount: 2000,
        published: false,
        simultaneousSubmissionsAllowed: true,
        maximumFee: { amount: 5, currency: 'USD' },
        aiUse: 'none',
        rightsConstraints: [],
      },
    })) as { ok: boolean; value?: { decision: string; rules: readonly unknown[] } };
    expect(validResult.ok).toBe(true);
    expect(validResult.value?.decision).toBe('eligible');
    expect(validResult.value?.rules.length).toBeGreaterThan(0);

    const leakedManuscript = (await check?.execute({
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: '2026-12-20T00:00:00.000Z',
      author: {
        genre: 'fiction',
        language: 'en',
        aiUse: 'none',
        rightsConstraints: [],
        manuscriptText: 'SECRET_MANUSCRIPT_SENTINEL',
      },
    })) as { ok: boolean; errors?: readonly { path: string; message: string }[] };
    expect(leakedManuscript.ok).toBe(false);
    expect(leakedManuscript.errors?.some((error) => error.path.includes('manuscriptText'))).toBe(
      true,
    );
  });

  it('executes plan_submission_schedule deterministically through the runtime adapter', async () => {
    const catalog = loadDemoCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;
    const definitions: RuntimeActionDefinition[] = [];
    registerWaveHunterActions(makeRuntime(definitions), catalog.value);
    const plan = definitions.find((definition) => definition.name === 'plan_submission_schedule');
    expect(plan).toBeDefined();

    const result = (await plan?.execute({
      opportunityIds: ['lantern-grove-fiction-demo', 'briarwood-speculative-demo'],
      asOf: '2026-12-20T00:00:00.000Z',
      work: {
        wordCount: 2500,
        simultaneousSubmissionsAllowed: true,
        budget: { amount: 10, currency: 'USD' },
      },
    })) as { ok: boolean; value?: { scheduled: readonly unknown[]; excluded: readonly unknown[] } };
    expect(result.ok).toBe(true);
    expect(result.value?.scheduled.length).toBeGreaterThan(0);
  });
});
