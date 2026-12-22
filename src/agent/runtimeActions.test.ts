import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadDemoCatalog } from '../data/demoCatalog';
import type { EligibilityReport } from '../eligibility/engine';
import type { SubmissionSchedule } from '../scheduler/scheduler';
import {
  SPECULATIVE_SHORT_STORY_PROFILE,
  extractEligibilityEvidenceFromPeerArtifact,
  extractSchedulerEvidenceFromPeerArtifact,
  toCoreActionAuthorInput,
  validatePeerGuidelinesArtifact,
} from './peerResult';
import type { NsdeployRuntime, RuntimeActionDefinition } from './runtimeContract';
import {
  createRuntimeCoreActionStore,
  executeRegisteredCoreAction,
  registerWaveHunterActions,
} from './runtimeActions';

function makeRuntime(definitions: RuntimeActionDefinition[]): NsdeployRuntime {
  const trace = Object.assign(new EventTarget(), { events: [] as readonly unknown[] });
  const registryMap = new Map<string, RuntimeActionDefinition>();
  return {
    engine: {
      top: null,
      onConsent: null,
      requestConsent: async () => 'decline',
      resetHistory: () => undefined,
      runTurn: async () => ({ text: '', turnId: 'test-turn' }),
      submitActions: async () => null,
      actions: {
        prepare: (component) => {
          const entry = registryMap.get(component.action);
          if (entry === undefined) throw new Error(`Unknown action: ${component.action}`);
          return [{ entry, ref: component.action, args: component.arguments ?? {} }];
        },
        execute: async (plan, confirm, invocationId) => {
          const items = plan as {
            readonly entry: RuntimeActionDefinition;
            readonly ref: string;
            readonly args: unknown;
          }[];
          const approved = await confirm(items);
          if (!approved) return null;
          const receipts = [];
          for (let i = 0; i < items.length; i += 1) {
            const item = items[i];
            if (item === undefined) continue;
            const result = await item.entry.execute(item.args);
            receipts.push({
              action: item.ref,
              requestId: `${invocationId}:${i}`,
              status: 'succeeded' as const,
              result,
            });
          }
          return receipts;
        },
      },
    },
    trace,
    actions: {
      register: (definition) => {
        definitions.push(definition);
        const ref = `https://wave-hunter.invalid/wave_hunter#${definition.name}`;
        registryMap.set(ref, definition);
        return ref;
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

  it('registers peer eligibility and scheduler evidence and executes check_eligibility and plan_submission_schedule via ActionRegistry', async () => {
    const catalog = loadDemoCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;

    const definitions: RuntimeActionDefinition[] = [];
    const runtime = makeRuntime(definitions);
    const store = createRuntimeCoreActionStore(catalog.value);
    const refs = registerWaveHunterActions(runtime, catalog.value, store);

    const briarwoodRaw = JSON.parse(
      readFileSync(
        new URL('../../public/fictional-nodes/briarwood/guidelines.json', import.meta.url),
        'utf8',
      ),
    ) as unknown;
    const briarwood = validatePeerGuidelinesArtifact(briarwoodRaw);
    expect(briarwood.ok).toBe(true);
    if (!briarwood.ok) return;

    const copperRaw = JSON.parse(
      readFileSync(
        new URL('../../public/fictional-nodes/copper-harbor/guidelines.json', import.meta.url),
        'utf8',
      ),
    ) as unknown;
    const copper = validatePeerGuidelinesArtifact(copperRaw);
    expect(copper.ok).toBe(true);
    if (!copper.ok) return;

    store.registerValidatedPeerOpportunity(
      briarwood.value.opportunity,
      extractEligibilityEvidenceFromPeerArtifact(briarwood.value),
      extractSchedulerEvidenceFromPeerArtifact(briarwood.value),
    );
    store.registerValidatedPeerOpportunity(
      copper.value.opportunity,
      extractEligibilityEvidenceFromPeerArtifact(copper.value),
      extractSchedulerEvidenceFromPeerArtifact(copper.value),
    );

    const eligibilityExec = await executeRegisteredCoreAction<EligibilityReport>(
      runtime,
      refs,
      'check_eligibility',
      {
        opportunityId: briarwood.value.opportunity.id,
        asOf: '2026-12-20T00:00:00.000Z',
        maxEvidenceAgeDays: 365,
        author: toCoreActionAuthorInput(SPECULATIVE_SHORT_STORY_PROFILE),
      },
      'test-peer-eligibility',
    );
    expect(eligibilityExec.ok).toBe(true);
    if (!eligibilityExec.ok) return;
    expect(eligibilityExec.value.receipt.status).toBe('succeeded');
    expect(eligibilityExec.value.receipt.action).toContain('#check_eligibility');
    expect(eligibilityExec.value.output.decision).toBe('ineligible');

    const scheduleExec = await executeRegisteredCoreAction<SubmissionSchedule>(
      runtime,
      refs,
      'plan_submission_schedule',
      {
        opportunityIds: [briarwood.value.opportunity.id, copper.value.opportunity.id],
        asOf: '2026-12-20T00:00:00.000Z',
        maxEvidenceAgeDays: 365,
        work: {
          wordCount: 3200,
          simultaneousSubmissionsAllowed: true,
          budget: { amount: 20, currency: 'USD' },
        },
      },
      'test-peer-schedule',
    );
    expect(scheduleExec.ok).toBe(true);
    if (!scheduleExec.ok) return;
    expect(scheduleExec.value.receipt.status).toBe('succeeded');
    expect(scheduleExec.value.receipt.action).toContain('#plan_submission_schedule');
    // Copper Harbor has unknown fee/deadline and no invented responseTimeDays,
    // so the scheduler preserves conservative unknown/unscheduled semantics.
    const copperScheduled = scheduleExec.value.output.scheduled.find(
      (item) => item.opportunityId === copper.value.opportunity.id,
    );
    const copperUnscheduled = scheduleExec.value.output.unscheduled.find(
      (item) => item.opportunityId === copper.value.opportunity.id,
    );
    expect(copperScheduled !== undefined || copperUnscheduled !== undefined).toBe(true);
    expect(
      store.context.schedulerEvidence.some(
        (entry) =>
          entry.opportunityId === copper.value.opportunity.id && entry.field === 'responseTimeDays',
      ),
    ).toBe(false);
  });
});
