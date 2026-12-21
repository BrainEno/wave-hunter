import { describe, expect, it } from 'vitest';
import { validateJsonSchema } from '../domain/jsonSchema';
import { loadDemoCatalog } from '../data/demoCatalog';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import {
  CORE_ACTIONS,
  checkEligibilityAction,
  getCoreAction,
  planSubmissionScheduleAction,
  type CoreActionContext,
} from './coreActions';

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
  it('exposes valid JSON Schemas and read-only effects', () => {
    expect(CORE_ACTIONS).toHaveLength(2);
    for (const action of CORE_ACTIONS) {
      expect(action.effect).toBe('read');
      expect(getCoreAction(action.name)).toBe(action);
      const schemaResult = validateJsonSchema(action.inputSchema);
      expect(schemaResult.ok).toBe(true);
    }
  });

  it('rejects any manuscript text or excerpt fields at the tool boundary', () => {
    const context = buildContext();
    const eligibilityAttempt = checkEligibilityAction.handler(
      {
        opportunityId: 'lantern-grove-fiction-demo',
        manuscript: 'PRIVATE STORY BODY',
        author: {
          genre: 'fiction',
          language: 'en',
          wordCount: 2000,
          published: false,
          simultaneousSubmissionsAllowed: true,
          maximumFee: { amount: 10, currency: 'USD' },
          aiUse: 'none',
          rightsConstraints: [],
        },
      },
      context,
    );
    expect(eligibilityAttempt.ok).toBe(false);
    if (!eligibilityAttempt.ok) {
      expect(eligibilityAttempt.errors.some((err) => err.message.includes('manuscript text'))).toBe(
        true,
      );
    }

    const nestedAttempt = planSubmissionScheduleAction.handler(
      {
        opportunityIds: ['lantern-grove-fiction-demo'],
        work: {
          wordCount: 2000,
          simultaneousSubmissionsAllowed: true,
          budget: { amount: 20, currency: 'USD' },
          excerpt: 'DO NOT ACCEPT EXCERPT',
        },
      },
      context,
    );
    expect(nestedAttempt.ok).toBe(false);
    if (!nestedAttempt.ok) {
      expect(nestedAttempt.errors.some((err) => err.message.includes('manuscript text'))).toBe(
        true,
      );
    }
  });

  it('evaluates eligibility cleanly for eligible, ineligible, and unknown records', () => {
    const context = buildContext();
    const eligibleResult = checkEligibilityAction.handler(
      {
        opportunityId: 'lantern-grove-fiction-demo',
        asOf: '2026-12-21T00:00:00Z',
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
      },
      context,
    );
    expect(eligibleResult.ok).toBe(true);
    if (eligibleResult.ok) {
      expect(eligibleResult.value.decision).toBe('eligible');
      expect(eligibleResult.value.rules.every((rule) => rule.status === 'pass')).toBe(true);
    }

    const disputedResult = checkEligibilityAction.handler(
      {
        opportunityId: 'demo-008',
        asOf: '2026-12-21T00:00:00Z',
        maxEvidenceAgeDays: 365,
        author: {
          genre: 'speculative',
          language: 'en',
          wordCount: 2000,
          published: false,
          simultaneousSubmissionsAllowed: null,
          maximumFee: { amount: 10, currency: 'USD' },
          aiUse: 'unknown',
          rightsConstraints: [],
        },
      },
      context,
    );
    expect(disputedResult.ok).toBe(true);
    if (disputedResult.ok) {
      expect(disputedResult.value.decision).toBe('needs-manual-verification');
      expect(disputedResult.value.rules.every((rule) => rule.status === 'unknown')).toBe(true);
    }
  });

  it('schedules conservatively respecting budget and simultaneous-submission rules', () => {
    const context = buildContext();
    const result = planSubmissionScheduleAction.handler(
      {
        opportunityIds: [
          'lantern-grove-fiction-demo',
          'briarwood-speculative-demo',
          'copper-harbor-poetry-demo',
        ],
        asOf: '2026-12-21T00:00:00Z',
        maxEvidenceAgeDays: 90,
        work: {
          wordCount: 1200,
          simultaneousSubmissionsAllowed: true,
          budget: { amount: 10, currency: 'USD' },
        },
      },
      context,
    );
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
