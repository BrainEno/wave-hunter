import Ajv from 'ajv';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { validateJsonSchema } from '../domain/jsonSchema';
import { loadDemoCatalog } from '../data/demoCatalog';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import * as eligibilityEngine from '../eligibility/engine';
import * as schedulerEngine from '../scheduler/scheduler';
import {
  CORE_ACTIONS,
  checkEligibilityAction,
  getCoreAction,
  planSubmissionScheduleAction,
  type CoreActionContext,
} from './coreActions';

const ajv = new Ajv({ strict: false, allErrors: true });
const validateEligibilitySchema = ajv.compile(checkEligibilityAction.inputSchema);
const validateSchedulerSchema = ajv.compile(planSubmissionScheduleAction.inputSchema);

const AS_OF = '2026-12-21T00:00:00Z';

function buildContext(): CoreActionContext {
  const catalog = loadDemoCatalog();
  if (!catalog.ok) {
    throw new Error('Demo catalog failed validation.');
  }
  const entries = buildDemoCheckableEntries(catalog.value.opportunities);
  const eligibilityEvidenceByOpportunity = new Map(
    entries.map((entry) => [entry.opportunity.id, entry.eligibilityEvidence]),
  );
  const schedulerEvidence = entries.flatMap((entry) => entry.schedulerEvidence);
  return {
    opportunities: entries.map((entry) => entry.opportunity),
    eligibilityEvidenceByOpportunity,
    schedulerEvidence,
  };
}

describe('core deterministic capability adapters', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('exposes valid strict single-type JSON Schemas and read-only effects', () => {
    expect(CORE_ACTIONS).toHaveLength(2);
    for (const action of CORE_ACTIONS) {
      expect(action.effect).toBe('read');
      expect(getCoreAction(action.name)).toBe(action);
      const schemaResult = validateJsonSchema(action.inputSchema);
      expect(schemaResult.ok).toBe(true);
    }
  });

  it('accepts schema-compliant eligibility input with all optional properties omitted and normalizes them to null', () => {
    const context = buildContext();
    const payload = {
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: AS_OF,
      author: {
        genre: 'fiction',
        language: 'en',
        aiUse: 'none',
        rightsConstraints: [],
      },
    };
    expect(validateEligibilitySchema(payload)).toBe(true);

    const result = checkEligibilityAction.handler(payload, context);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const statusByRule = new Map(result.value.rules.map((rule) => [rule.ruleId, rule.status]));
    expect(result.value.decision).toBe('needs-manual-verification');
    expect(statusByRule.get('genre')).toBe('pass');
    expect(statusByRule.get('language')).toBe('pass');
    expect(statusByRule.get('minimum-words')).toBe('unknown');
    expect(statusByRule.get('maximum-words')).toBe('unknown');
    expect(statusByRule.get('previously-published')).toBe('unknown');
    expect(statusByRule.get('simultaneous-submissions')).toBe('unknown');
    expect(statusByRule.get('fee-budget')).toBe('unknown');
  });

  it('accepts schema-compliant scheduler input with optional properties omitted and excludes conservatively', () => {
    const context = buildContext();
    const payload = {
      opportunityIds: ['lantern-grove-fiction-demo', 'copper-harbor-poetry-demo'],
      asOf: AS_OF,
      work: {
        budget: { amount: 15, currency: 'USD' },
      },
    };
    expect(validateSchedulerSchema(payload)).toBe(true);

    const result = planSubmissionScheduleAction.handler(payload, context);
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.scheduled).toHaveLength(0);
    expect(result.value.unscheduled).toHaveLength(2);
    expect(
      result.value.unscheduled.some((item) => item.reason.toLowerCase().includes('word count')),
    ).toBe(true);
  });

  it('rejects explicit null on optional fields to remain consistent with single-type JSON Schema', () => {
    const context = buildContext();

    const eligibilityNull = {
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: AS_OF,
      author: {
        genre: 'fiction',
        language: 'en',
        wordCount: null,
        published: null,
        simultaneousSubmissionsAllowed: null,
        maximumFee: null,
        aiUse: 'none',
        rightsConstraints: [],
      },
    };
    expect(validateEligibilitySchema(eligibilityNull)).toBe(false);
    expect(checkEligibilityAction.handler(eligibilityNull, context).ok).toBe(false);

    const schedulerNull = {
      opportunityIds: ['lantern-grove-fiction-demo'],
      asOf: AS_OF,
      work: {
        wordCount: null,
        simultaneousSubmissionsAllowed: null,
        budget: { amount: 10, currency: 'USD' },
      },
    };
    expect(validateSchedulerSchema(schedulerNull)).toBe(false);
    expect(planSubmissionScheduleAction.handler(schedulerNull, context).ok).toBe(false);
  });

  it('rejects missing required author fields and unknown nested properties', () => {
    const context = buildContext();

    const missingRequired = {
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: AS_OF,
      author: {
        genre: 'fiction',
        // Missing language, aiUse, rightsConstraints
      },
    };
    expect(validateEligibilitySchema(missingRequired)).toBe(false);
    const missingResult = checkEligibilityAction.handler(missingRequired, context);
    expect(missingResult.ok).toBe(false);
    if (!missingResult.ok) {
      const paths = missingResult.errors.map((error) => error.path);
      expect(paths).toContain('author.language');
      expect(paths).toContain('author.aiUse');
      expect(paths).toContain('author.rightsConstraints');
    }

    const nestedUnknownFee = {
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: AS_OF,
      author: {
        genre: 'fiction',
        language: 'en',
        maximumFee: { amount: 10, currency: 'USD', unexpected: true },
        aiUse: 'none',
        rightsConstraints: [],
      },
    };
    expect(validateEligibilitySchema(nestedUnknownFee)).toBe(false);
    expect(checkEligibilityAction.handler(nestedUnknownFee, context).ok).toBe(false);

    const nestedUnknownBudget = {
      opportunityIds: ['lantern-grove-fiction-demo'],
      asOf: AS_OF,
      work: {
        budget: { amount: 10, currency: 'USD', note: 'extra' },
      },
    };
    expect(validateSchedulerSchema(nestedUnknownBudget)).toBe(false);
    expect(planSubmissionScheduleAction.handler(nestedUnknownBudget, context).ok).toBe(false);
  });

  it('recursively rejects forbidden manuscript keys across nested objects and arrays without invoking engines or echoing content', () => {
    const context = buildContext();
    const secret = 'PRIVATE-MANUSCRIPT-BODY-SENTINEL-8841';
    const eligibilitySpy = vi.spyOn(eligibilityEngine, 'evaluateEligibility');
    const schedulerSpy = vi.spyOn(schedulerEngine, 'scheduleSubmissions');

    const eligibilityCases: readonly { label: string; payload: unknown; expectedPath: string }[] = [
      {
        label: 'top-level manuscript',
        expectedPath: 'manuscript',
        payload: {
          opportunityId: 'lantern-grove-fiction-demo',
          asOf: AS_OF,
          manuscript: secret,
          author: { genre: 'fiction', language: 'en', aiUse: 'none', rightsConstraints: [] },
        },
      },
      {
        label: 'author.maximumFee.manuscript',
        expectedPath: 'author.maximumFee.manuscript',
        payload: {
          opportunityId: 'lantern-grove-fiction-demo',
          asOf: AS_OF,
          author: {
            genre: 'fiction',
            language: 'en',
            maximumFee: { amount: 10, currency: 'USD', manuscript: secret },
            aiUse: 'none',
            rightsConstraints: [],
          },
        },
      },
      {
        label: 'author.maximumFee.content',
        expectedPath: 'author.maximumFee.content',
        payload: {
          opportunityId: 'lantern-grove-fiction-demo',
          asOf: AS_OF,
          author: {
            genre: 'fiction',
            language: 'en',
            maximumFee: { amount: 10, currency: 'USD', content: secret },
            aiUse: 'none',
            rightsConstraints: [],
          },
        },
      },
      {
        label: 'nested array object text',
        expectedPath: 'author.rightsConstraints[0].nested.text',
        payload: {
          opportunityId: 'lantern-grove-fiction-demo',
          asOf: AS_OF,
          author: {
            genre: 'fiction',
            language: 'en',
            aiUse: 'none',
            rightsConstraints: [{ nested: { text: secret } }],
          },
        },
      },
      {
        label: 'deep manuscriptText',
        expectedPath: 'author.maximumFee.meta.manuscriptText',
        payload: {
          opportunityId: 'lantern-grove-fiction-demo',
          asOf: AS_OF,
          author: {
            genre: 'fiction',
            language: 'en',
            maximumFee: { amount: 5, currency: 'USD', meta: { manuscriptText: secret } },
            aiUse: 'none',
            rightsConstraints: [],
          },
        },
      },
    ];

    for (const testCase of eligibilityCases) {
      const result = checkEligibilityAction.handler(testCase.payload, context);
      expect(result.ok, testCase.label).toBe(false);
      if (!result.ok) {
        expect(
          result.errors.some((err) => err.path === testCase.expectedPath),
          `${testCase.label}: ${JSON.stringify(result.errors)}`,
        ).toBe(true);
        expect(JSON.stringify(result.errors)).not.toContain(secret);
      }
    }

    const schedulerCases: readonly { label: string; payload: unknown; expectedPath: string }[] = [
      {
        label: 'top-level draft',
        expectedPath: 'draft',
        payload: {
          opportunityIds: ['lantern-grove-fiction-demo'],
          asOf: AS_OF,
          draft: secret,
          work: { budget: { amount: 20, currency: 'USD' } },
        },
      },
      {
        label: 'work.budget.manuscript',
        expectedPath: 'work.budget.manuscript',
        payload: {
          opportunityIds: ['lantern-grove-fiction-demo'],
          asOf: AS_OF,
          work: { budget: { amount: 20, currency: 'USD', manuscript: secret } },
        },
      },
      {
        label: 'work.excerpt',
        expectedPath: 'work.excerpt',
        payload: {
          opportunityIds: ['lantern-grove-fiction-demo'],
          asOf: AS_OF,
          work: { budget: { amount: 20, currency: 'USD' }, excerpt: secret },
        },
      },
      {
        label: 'array nested body',
        expectedPath: 'opportunityIds[0].body',
        payload: {
          opportunityIds: [{ body: secret }],
          asOf: AS_OF,
          work: { budget: { amount: 20, currency: 'USD' } },
        },
      },
      {
        label: 'nested content',
        expectedPath: 'work.budget.nested[0].content',
        payload: {
          opportunityIds: ['lantern-grove-fiction-demo'],
          asOf: AS_OF,
          work: { budget: { amount: 20, currency: 'USD', nested: [{ content: secret }] } },
        },
      },
    ];

    for (const testCase of schedulerCases) {
      const result = planSubmissionScheduleAction.handler(testCase.payload, context);
      expect(result.ok, testCase.label).toBe(false);
      if (!result.ok) {
        expect(
          result.errors.some((err) => err.path === testCase.expectedPath),
          `${testCase.label}: ${JSON.stringify(result.errors)}`,
        ).toBe(true);
        expect(JSON.stringify(result.errors)).not.toContain(secret);
      }
    }

    // Circular object references must terminate cleanly and never call engines.
    const cyclic: Record<string, unknown> = {
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: AS_OF,
      author: { genre: 'fiction', language: 'en', aiUse: 'none', rightsConstraints: [] },
    };
    cyclic['self'] = cyclic;
    const cyclicResult = checkEligibilityAction.handler(cyclic, context);
    expect(cyclicResult.ok).toBe(false);

    expect(eligibilitySpy).not.toHaveBeenCalled();
    expect(schedulerSpy).not.toHaveBeenCalled();
  });

  it('requires explicit asOf and remains deterministic across system clock changes', () => {
    const context = buildContext();

    const missingAsOfEligibility = {
      opportunityId: 'lantern-grove-fiction-demo',
      author: { genre: 'fiction', language: 'en', aiUse: 'none', rightsConstraints: [] },
    };
    expect(validateEligibilitySchema(missingAsOfEligibility)).toBe(false);
    const eligErr = checkEligibilityAction.handler(missingAsOfEligibility, context);
    expect(eligErr.ok).toBe(false);
    if (!eligErr.ok) {
      expect(eligErr.errors.some((err) => err.path === 'asOf')).toBe(true);
    }

    const missingAsOfScheduler = {
      opportunityIds: ['lantern-grove-fiction-demo'],
      work: { budget: { amount: 20, currency: 'USD' } },
    };
    expect(validateSchedulerSchema(missingAsOfScheduler)).toBe(false);
    const schedErr = planSubmissionScheduleAction.handler(missingAsOfScheduler, context);
    expect(schedErr.ok).toBe(false);
    if (!schedErr.ok) {
      expect(schedErr.errors.some((err) => err.path === 'asOf')).toBe(true);
    }

    const eligPayload = {
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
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
    };
    const schedPayload = {
      opportunityIds: ['lantern-grove-fiction-demo', 'briarwood-speculative-demo'],
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      work: {
        wordCount: 1200,
        simultaneousSubmissionsAllowed: true,
        budget: { amount: 20, currency: 'USD' },
      },
    };

    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-21T00:00:00Z'));
    const eligFirst = checkEligibilityAction.handler(eligPayload, context);
    const schedFirst = planSubmissionScheduleAction.handler(schedPayload, context);

    vi.setSystemTime(new Date('2035-06-15T12:34:56Z'));
    const eligSecond = checkEligibilityAction.handler(eligPayload, context);
    const schedSecond = planSubmissionScheduleAction.handler(schedPayload, context);

    expect(eligFirst).toEqual(eligSecond);
    expect(schedFirst).toEqual(schedSecond);
  });

  it('evaluates eligibility cleanly for eligible and disputed records', () => {
    const context = buildContext();
    const eligiblePayload = {
      opportunityId: 'lantern-grove-fiction-demo',
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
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
    };
    expect(validateEligibilitySchema(eligiblePayload)).toBe(true);
    const eligibleResult = checkEligibilityAction.handler(eligiblePayload, context);
    expect(eligibleResult.ok).toBe(true);
    if (eligibleResult.ok) {
      expect(eligibleResult.value.decision).toBe('eligible');
      expect(eligibleResult.value.rules.every((rule) => rule.status === 'pass')).toBe(true);
    }

    const disputedPayload = {
      opportunityId: 'demo-008',
      asOf: AS_OF,
      maxEvidenceAgeDays: 365,
      author: {
        genre: 'speculative',
        language: 'en',
        wordCount: 2000,
        published: false,
        maximumFee: { amount: 10, currency: 'USD' },
        aiUse: 'unknown',
        rightsConstraints: [],
      },
    };
    expect(validateEligibilitySchema(disputedPayload)).toBe(true);
    const disputedResult = checkEligibilityAction.handler(disputedPayload, context);
    expect(disputedResult.ok).toBe(true);
    if (disputedResult.ok) {
      expect(disputedResult.value.decision).toBe('needs-manual-verification');
      expect(disputedResult.value.rules.every((rule) => rule.status === 'unknown')).toBe(true);
    }
  });

  it('schedules conservatively respecting budget and simultaneous-submission rules', () => {
    const context = buildContext();
    const payload = {
      opportunityIds: [
        'lantern-grove-fiction-demo',
        'briarwood-speculative-demo',
        'copper-harbor-poetry-demo',
      ],
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      work: {
        wordCount: 1200,
        simultaneousSubmissionsAllowed: true,
        budget: { amount: 10, currency: 'USD' },
      },
    };
    expect(validateSchedulerSchema(payload)).toBe(true);
    const result = planSubmissionScheduleAction.handler(payload, context);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.scheduled.map((item) => item.opportunityId)).toEqual([
        'lantern-grove-fiction-demo',
      ]);
      expect(result.value.budgetUsed).toBe(0);
      expect(result.value.budgetRemaining).toBe(10);
      expect(result.value.unscheduled).toHaveLength(2);
    }
  });
});
