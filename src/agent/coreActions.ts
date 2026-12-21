/**
 * Pure deterministic capability adapters wrapping `evaluateEligibility` and
 * `scheduleSubmissions` with strict JSON Schemas and manuscript-privacy checks.
 *
 * Unlike `siteActions.ts` (which mirrors the discovery tools declared in
 * `public/agent-manifest.json`), these core actions are ready for future
 * manifest registration or an MCP facade without changing the published
 * browser skeleton manifest prematurely.
 *
 * Privacy guarantee:
 * - Neither action accepts manuscript text, excerpts, or bodies.
 * - Any payload containing forbidden manuscript keys is rejected before calling
 *   the deterministic core.
 */

import { GENRES, type Opportunity } from '../domain/opportunity';
import type { JsonSchema } from '../domain/jsonSchema';
import {
  failure,
  isIsoInstant,
  isRecord,
  success,
  type ValidationError,
  type ValidationResult,
} from '../domain/validation';
import {
  evaluateEligibility,
  type EligibilityEvidence,
  type EligibilityReport,
} from '../eligibility/engine';
import {
  scheduleSubmissions,
  type SchedulerEvidence,
  type SubmissionSchedule,
} from '../scheduler/scheduler';

const FORBIDDEN_PRIVACY_KEYS = new Set([
  'manuscript',
  'manuscriptText',
  'body',
  'text',
  'excerpt',
  'content',
  'draft',
]);

const DEFAULT_MAX_EVIDENCE_AGE_DAYS = 90;

/** Shared privacy guard ensuring raw manuscript keys never enter tool calls. */
function rejectManuscriptKeys(
  record: Record<string, unknown>,
  pathPrefix: string,
  errors: ValidationError[],
): void {
  for (const key of Object.keys(record)) {
    if (FORBIDDEN_PRIVACY_KEYS.has(key)) {
      errors.push({
        path: `${pathPrefix}${key}`,
        message: `Forbidden field "${key}": manuscript text must stay in the browser and never enter tool arguments.`,
      });
    }
  }
}

export interface CoreActionContext {
  readonly opportunities: readonly Opportunity[];
  readonly eligibilityEvidenceByOpportunity: ReadonlyMap<string, readonly EligibilityEvidence[]>;
  readonly schedulerEvidence: readonly SchedulerEvidence[];
}

export interface CoreActionDefinition<TOutput> {
  readonly name: string;
  readonly description: string;
  readonly effect: 'read';
  readonly inputSchema: JsonSchema;
  readonly handler: (rawInput: unknown, context: CoreActionContext) => ValidationResult<TOutput>;
}

/** Deterministic `check_eligibility` capability definition. */
export const checkEligibilityAction: CoreActionDefinition<EligibilityReport> = {
  name: 'check_eligibility',
  description:
    'Evaluate a single opportunity against structured author work attributes (never manuscript text) and return pass/fail/unknown rules with official evidence.',
  effect: 'read',
  inputSchema: {
    type: 'object',
    required: ['opportunityId', 'author'],
    additionalProperties: false,
    properties: {
      opportunityId: { type: 'string' },
      asOf: { type: 'string' },
      maxEvidenceAgeDays: { type: 'integer' },
      author: {
        type: 'object',
        required: ['genre', 'language', 'aiUse', 'rightsConstraints'],
        additionalProperties: false,
        properties: {
          genre: { type: 'string', enum: GENRES },
          language: { type: 'string' },
          wordCount: {
            type: 'integer',
            description: 'Locally computed word count (omit or pass null when unknown).',
          },
          published: {
            type: 'boolean',
            description:
              'Whether the work was previously published (omit or pass null when unknown).',
          },
          simultaneousSubmissionsAllowed: {
            type: 'boolean',
            description:
              'Whether simultaneous submissions are needed (omit or pass null when unknown).',
          },
          maximumFee: {
            type: 'object',
            description: 'Maximum acceptable fee (omit or pass null when unknown).',
            additionalProperties: false,
            required: ['amount', 'currency'],
            properties: {
              amount: { type: 'number' },
              currency: { type: 'string' },
            },
          },
          aiUse: { type: 'string', enum: ['none', 'used', 'unknown'] },
          rightsConstraints: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
  handler: (rawInput, context) => {
    const errors: ValidationError[] = [];
    if (!isRecord(rawInput)) {
      return failure([{ path: 'input', message: 'Expected an object.' }]);
    }
    rejectManuscriptKeys(rawInput, '', errors);
    const allowedTop = new Set(['opportunityId', 'author', 'asOf', 'maxEvidenceAgeDays']);
    for (const key of Object.keys(rawInput)) {
      if (!allowedTop.has(key) && !FORBIDDEN_PRIVACY_KEYS.has(key)) {
        errors.push({ path: key, message: `Unknown input field: ${key}.` });
      }
    }
    const opportunityId = rawInput['opportunityId'];
    if (typeof opportunityId !== 'string' || opportunityId.trim() === '') {
      errors.push({ path: 'opportunityId', message: 'Expected a non-empty opportunityId.' });
    }
    const author = rawInput['author'];
    if (isRecord(author)) {
      rejectManuscriptKeys(author, 'author.', errors);
    } else {
      errors.push({ path: 'author', message: 'Expected an author attributes object.' });
    }
    const asOfRaw = rawInput['asOf'];
    const asOf = asOfRaw === undefined ? new Date().toISOString() : asOfRaw;
    if (typeof asOf !== 'string' || !isIsoInstant(asOf)) {
      errors.push({ path: 'asOf', message: 'Expected a valid ISO 8601 instant.' });
    }
    const maxAgeRaw = rawInput['maxEvidenceAgeDays'];
    const maxEvidenceAgeDays = maxAgeRaw === undefined ? DEFAULT_MAX_EVIDENCE_AGE_DAYS : maxAgeRaw;
    if (
      typeof maxEvidenceAgeDays !== 'number' ||
      !Number.isInteger(maxEvidenceAgeDays) ||
      maxEvidenceAgeDays < 0
    ) {
      errors.push({
        path: 'maxEvidenceAgeDays',
        message: 'Expected a non-negative integer.',
      });
    }
    if (errors.length > 0 || typeof opportunityId !== 'string' || typeof asOf !== 'string') {
      return failure(errors);
    }
    const opportunity = context.opportunities.find((item) => item.id === opportunityId);
    if (opportunity === undefined) {
      return failure([
        { path: 'opportunityId', message: `Opportunity "${opportunityId}" was not found.` },
      ]);
    }
    const evidence = context.eligibilityEvidenceByOpportunity.get(opportunityId) ?? [];
    const evaluated = evaluateEligibility({
      opportunity,
      author,
      evidence,
      asOf,
      maxEvidenceAgeDays,
    });
    return evaluated.ok ? success(evaluated.value) : failure(evaluated.errors);
  },
};

/** Deterministic `plan_submission_schedule` capability definition. */
export const planSubmissionScheduleAction: CoreActionDefinition<SubmissionSchedule> = {
  name: 'plan_submission_schedule',
  description:
    'Compute a conservative, evidence-backed submission schedule across selected opportunities respecting fee budgets, closing windows, and simultaneous-submission policies.',
  effect: 'read',
  inputSchema: {
    type: 'object',
    required: ['opportunityIds', 'work'],
    additionalProperties: false,
    properties: {
      opportunityIds: { type: 'array', items: { type: 'string' } },
      asOf: { type: 'string' },
      maxEvidenceAgeDays: { type: 'integer' },
      work: {
        type: 'object',
        required: ['budget'],
        additionalProperties: false,
        properties: {
          wordCount: {
            type: 'integer',
            description: 'Locally computed word count (pass null when unknown).',
          },
          simultaneousSubmissionsAllowed: {
            type: 'boolean',
            description: 'Whether simultaneous submissions are allowed (pass null when unknown).',
          },
          budget: {
            type: 'object',
            required: ['amount', 'currency'],
            additionalProperties: false,
            properties: {
              amount: { type: 'number' },
              currency: { type: 'string' },
            },
          },
        },
      },
    },
  },
  handler: (rawInput, context) => {
    const errors: ValidationError[] = [];
    if (!isRecord(rawInput)) {
      return failure([{ path: 'input', message: 'Expected an object.' }]);
    }
    rejectManuscriptKeys(rawInput, '', errors);
    const allowedTop = new Set(['opportunityIds', 'work', 'asOf', 'maxEvidenceAgeDays']);
    for (const key of Object.keys(rawInput)) {
      if (!allowedTop.has(key) && !FORBIDDEN_PRIVACY_KEYS.has(key)) {
        errors.push({ path: key, message: `Unknown input field: ${key}.` });
      }
    }
    const idsRaw = rawInput['opportunityIds'];
    let opportunityIds: string[] | undefined;
    if (
      !Array.isArray(idsRaw) ||
      idsRaw.length === 0 ||
      !idsRaw.every(
        (item: unknown): item is string => typeof item === 'string' && item.trim() !== '',
      )
    ) {
      errors.push({
        path: 'opportunityIds',
        message: 'Expected a non-empty array of opportunity IDs.',
      });
    } else {
      opportunityIds = idsRaw;
    }
    const work = rawInput['work'];
    if (isRecord(work)) {
      rejectManuscriptKeys(work, 'work.', errors);
    } else {
      errors.push({ path: 'work', message: 'Expected a work and budget object.' });
    }
    const asOfRaw = rawInput['asOf'];
    const asOf = asOfRaw === undefined ? new Date().toISOString() : asOfRaw;
    if (typeof asOf !== 'string' || !isIsoInstant(asOf)) {
      errors.push({ path: 'asOf', message: 'Expected a valid ISO 8601 instant.' });
    }
    const maxAgeRaw = rawInput['maxEvidenceAgeDays'];
    const maxEvidenceAgeDays = maxAgeRaw === undefined ? DEFAULT_MAX_EVIDENCE_AGE_DAYS : maxAgeRaw;
    if (
      typeof maxEvidenceAgeDays !== 'number' ||
      !Number.isInteger(maxEvidenceAgeDays) ||
      maxEvidenceAgeDays < 0
    ) {
      errors.push({
        path: 'maxEvidenceAgeDays',
        message: 'Expected a non-negative integer.',
      });
    }
    if (errors.length > 0 || opportunityIds === undefined || typeof asOf !== 'string') {
      return failure(errors);
    }

    const selectedOpportunities: Opportunity[] = [];
    for (const id of opportunityIds) {
      const found = context.opportunities.find((item) => item.id === id);
      if (found === undefined) {
        errors.push({ path: 'opportunityIds', message: `Opportunity "${id}" was not found.` });
      } else {
        selectedOpportunities.push(found);
      }
    }
    if (errors.length > 0) {
      return failure(errors);
    }
    const selectedIds = new Set(opportunityIds);
    const filteredEvidence = context.schedulerEvidence.filter((item) =>
      selectedIds.has(item.opportunityId),
    );
    const scheduled = scheduleSubmissions({
      work,
      opportunities: selectedOpportunities,
      evidence: filteredEvidence,
      asOf,
      maxEvidenceAgeDays,
    });
    return scheduled.ok ? success(scheduled.value) : failure(scheduled.errors);
  },
};

export const CORE_ACTIONS: readonly CoreActionDefinition<unknown>[] = [
  checkEligibilityAction,
  planSubmissionScheduleAction,
];

export function getCoreAction(name: string): CoreActionDefinition<unknown> | undefined {
  return CORE_ACTIONS.find((action) => action.name === name);
}
