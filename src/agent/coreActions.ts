/**
 * Pure deterministic capability adapters wrapping `evaluateEligibility` and
 * `scheduleSubmissions` with strict JSON Schemas and manuscript-privacy checks.
 *
 * Unlike `siteActions.ts` (which mirrors the discovery tools declared in
 * `public/agent-manifest.json`), these core actions are ready for future
 * manifest registration or an MCP facade without changing the published
 * browser skeleton manifest prematurely.
 *
 * Contract guarantees:
 * - Preserves the repository's strict single-type JSON Schema subset
 *   (`src/domain/jsonSchema.ts`). Unknown optional values are represented by
 *   omitting the property; handlers reject explicit `null` to stay consistent
 *   with the published schema and normalize omitted optional fields to `null`
 *   before invoking the deterministic engines.
 * - Requires an explicit ISO 8601 `asOf` evaluation instant so calls never
 *   depend on the system clock.
 * - Recursively rejects forbidden manuscript-related keys anywhere in the
 *   input object/array graph without echoing offending values.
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

const FORBIDDEN_PRIVACY_KEYS: ReadonlySet<string> = new Set([
  'manuscript',
  'manuscriptText',
  'body',
  'text',
  'excerpt',
  'content',
  'draft',
]);

const DEFAULT_MAX_EVIDENCE_AGE_DAYS = 90;

const ELIGIBILITY_TOP_KEYS: ReadonlySet<string> = new Set([
  'opportunityId',
  'author',
  'asOf',
  'maxEvidenceAgeDays',
]);
const ELIGIBILITY_AUTHOR_KEYS: ReadonlySet<string> = new Set([
  'genre',
  'language',
  'wordCount',
  'published',
  'simultaneousSubmissionsAllowed',
  'maximumFee',
  'aiUse',
  'rightsConstraints',
]);
const MONEY_KEYS: ReadonlySet<string> = new Set(['amount', 'currency']);
const AI_USE_VALUES: ReadonlySet<string> = new Set(['none', 'used', 'unknown']);
const GENRE_VALUES: ReadonlySet<string> = new Set(GENRES);

const SCHEDULER_TOP_KEYS: ReadonlySet<string> = new Set([
  'opportunityIds',
  'work',
  'asOf',
  'maxEvidenceAgeDays',
]);
const SCHEDULER_WORK_KEYS: ReadonlySet<string> = new Set([
  'wordCount',
  'simultaneousSubmissionsAllowed',
  'budget',
]);

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/**
 * Recursively inspect an untrusted value for forbidden manuscript-related keys.
 * Reports only structural paths and key names — never offending values.
 * Guards against circular object references so recursion always terminates.
 */
function rejectForbiddenManuscriptKeys(
  value: unknown,
  path: string,
  errors: ValidationError[],
  seen: WeakSet<object>,
): void {
  if (typeof value !== 'object' || value === null) return;
  if (seen.has(value)) {
    errors.push({
      path: path === '' ? 'input' : path,
      message: 'Circular reference is not allowed in tool input.',
    });
    return;
  }
  seen.add(value);
  if (Array.isArray(value)) {
    value.forEach((item, index) => {
      rejectForbiddenManuscriptKeys(item, `${path}[${index}]`, errors, seen);
    });
    return;
  }
  for (const key of Object.keys(value)) {
    const childPath = path === '' ? key : `${path}.${key}`;
    if (FORBIDDEN_PRIVACY_KEYS.has(key)) {
      errors.push({
        path: childPath,
        message: `Forbidden field "${key}": manuscript text must stay in the browser and never enter tool arguments.`,
      });
    }
    const entry = (value as Record<string, unknown>)[key];
    rejectForbiddenManuscriptKeys(entry, childPath, errors, seen);
  }
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: ReadonlySet<string>,
  prefix: string,
  errors: ValidationError[],
): void {
  for (const key of Object.keys(record)) {
    if (!allowed.has(key)) {
      errors.push({
        path: prefix === '' ? key : `${prefix}.${key}`,
        message: `Unknown input field: ${key}.`,
      });
    }
  }
}

function parseMoneyObject(
  raw: unknown,
  path: string,
  errors: ValidationError[],
): { readonly amount: number; readonly currency: string } | undefined {
  if (!isRecord(raw)) {
    errors.push({ path, message: 'Expected an object with numeric amount and currency string.' });
    return undefined;
  }
  rejectUnknownKeys(raw, MONEY_KEYS, path, errors);
  const amount = raw['amount'];
  const currency = raw['currency'];
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    errors.push({ path: `${path}.amount`, message: 'Expected a finite non-negative number.' });
  }
  if (typeof currency !== 'string' || !/^[A-Za-z]{3}$/.test(currency)) {
    errors.push({
      path: `${path}.currency`,
      message: 'Expected a 3-letter ISO-4217 currency code.',
    });
  }
  if (
    typeof amount !== 'number' ||
    !Number.isFinite(amount) ||
    amount < 0 ||
    typeof currency !== 'string' ||
    !/^[A-Za-z]{3}$/.test(currency)
  ) {
    return undefined;
  }
  return { amount, currency: currency.toUpperCase() };
}

function parseRequiredAsOf(
  record: Record<string, unknown>,
  errors: ValidationError[],
): string | undefined {
  const asOfRaw = record['asOf'];
  if (!hasOwn(record, 'asOf') || asOfRaw === undefined) {
    errors.push({
      path: 'asOf',
      message:
        'Explicit ISO 8601 evaluation instant (asOf) is required for deterministic execution.',
    });
    return undefined;
  }
  if (typeof asOfRaw !== 'string' || !isIsoInstant(asOfRaw)) {
    errors.push({ path: 'asOf', message: 'Expected a valid ISO 8601 instant.' });
    return undefined;
  }
  return asOfRaw;
}

function parseOptionalMaxAge(
  record: Record<string, unknown>,
  errors: ValidationError[],
): number | undefined {
  if (!hasOwn(record, 'maxEvidenceAgeDays') || record['maxEvidenceAgeDays'] === undefined) {
    return DEFAULT_MAX_EVIDENCE_AGE_DAYS;
  }
  const raw = record['maxEvidenceAgeDays'];
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0) {
    errors.push({ path: 'maxEvidenceAgeDays', message: 'Expected a non-negative integer.' });
    return undefined;
  }
  return raw;
}

function normalizeOptionalInteger(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
): number | null | undefined {
  if (!hasOwn(record, key) || record[key] === undefined) {
    return null;
  }
  const value = record[key];
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    errors.push({
      path,
      message: 'Expected a non-negative integer (omit this field when unknown).',
    });
    return undefined;
  }
  return value;
}

function normalizeOptionalBoolean(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
): boolean | null | undefined {
  if (!hasOwn(record, key) || record[key] === undefined) {
    return null;
  }
  const value = record[key];
  if (typeof value !== 'boolean') {
    errors.push({
      path,
      message: 'Expected a boolean (omit this field when unknown).',
    });
    return undefined;
  }
  return value;
}

function normalizeEligibilityAuthor(
  rawAuthor: unknown,
  errors: ValidationError[],
): Record<string, unknown> | undefined {
  if (!isRecord(rawAuthor)) {
    errors.push({ path: 'author', message: 'Expected an author attributes object.' });
    return undefined;
  }
  rejectUnknownKeys(rawAuthor, ELIGIBILITY_AUTHOR_KEYS, 'author', errors);

  const genre = rawAuthor['genre'];
  if (typeof genre !== 'string' || !GENRE_VALUES.has(genre)) {
    errors.push({
      path: 'author.genre',
      message: `Expected one of [${GENRES.join(', ')}].`,
    });
  }
  const language = rawAuthor['language'];
  if (typeof language !== 'string' || language.trim() === '') {
    errors.push({
      path: 'author.language',
      message: 'Expected a non-empty language identifier.',
    });
  }
  const aiUse = rawAuthor['aiUse'];
  if (typeof aiUse !== 'string' || !AI_USE_VALUES.has(aiUse)) {
    errors.push({
      path: 'author.aiUse',
      message: 'Expected one of [none, used, unknown].',
    });
  }
  const rightsConstraints = rawAuthor['rightsConstraints'];
  if (
    !Array.isArray(rightsConstraints) ||
    !rightsConstraints.every((entry: unknown) => typeof entry === 'string' && entry.trim() !== '')
  ) {
    errors.push({
      path: 'author.rightsConstraints',
      message: 'Expected an array of non-empty rights constraint strings.',
    });
  }

  const wordCount = normalizeOptionalInteger(rawAuthor, 'wordCount', 'author.wordCount', errors);
  const published = normalizeOptionalBoolean(rawAuthor, 'published', 'author.published', errors);
  const simultaneousSubmissionsAllowed = normalizeOptionalBoolean(
    rawAuthor,
    'simultaneousSubmissionsAllowed',
    'author.simultaneousSubmissionsAllowed',
    errors,
  );

  let maximumFee: { readonly amount: number; readonly currency: string } | null = null;
  if (hasOwn(rawAuthor, 'maximumFee') && rawAuthor['maximumFee'] !== undefined) {
    const parsedFee = parseMoneyObject(rawAuthor['maximumFee'], 'author.maximumFee', errors);
    if (parsedFee !== undefined) {
      maximumFee = parsedFee;
    }
  }

  if (errors.length > 0) return undefined;
  return {
    genre,
    language,
    wordCount,
    published,
    simultaneousSubmissionsAllowed,
    maximumFee,
    aiUse,
    rightsConstraints,
  };
}

function normalizeSchedulerWork(
  rawWork: unknown,
  errors: ValidationError[],
): Record<string, unknown> | undefined {
  if (!isRecord(rawWork)) {
    errors.push({ path: 'work', message: 'Expected a work and budget object.' });
    return undefined;
  }
  rejectUnknownKeys(rawWork, SCHEDULER_WORK_KEYS, 'work', errors);

  const wordCount = normalizeOptionalInteger(rawWork, 'wordCount', 'work.wordCount', errors);
  const simultaneousSubmissionsAllowed = normalizeOptionalBoolean(
    rawWork,
    'simultaneousSubmissionsAllowed',
    'work.simultaneousSubmissionsAllowed',
    errors,
  );
  const budget = parseMoneyObject(rawWork['budget'], 'work.budget', errors);

  if (errors.length > 0 || budget === undefined) return undefined;
  return {
    wordCount,
    simultaneousSubmissionsAllowed,
    budget,
  };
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
    required: ['opportunityId', 'author', 'asOf'],
    additionalProperties: false,
    properties: {
      opportunityId: { type: 'string' },
      asOf: {
        type: 'string',
        description: 'Explicit ISO 8601 evaluation instant required for deterministic evaluation.',
      },
      maxEvidenceAgeDays: {
        type: 'integer',
        description: 'Maximum acceptable evidence age in days (defaults to 90 when omitted).',
      },
      author: {
        type: 'object',
        required: ['genre', 'language', 'aiUse', 'rightsConstraints'],
        additionalProperties: false,
        properties: {
          genre: { type: 'string', enum: GENRES },
          language: { type: 'string' },
          wordCount: {
            type: 'integer',
            description: 'Locally computed non-negative integer word count. Omit when unknown.',
          },
          published: {
            type: 'boolean',
            description: 'Whether the work was previously published. Omit when unknown.',
          },
          simultaneousSubmissionsAllowed: {
            type: 'boolean',
            description: 'Whether simultaneous submissions are needed. Omit when unknown.',
          },
          maximumFee: {
            type: 'object',
            description: 'Maximum acceptable submission fee. Omit when unknown.',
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
    const privacyErrors: ValidationError[] = [];
    rejectForbiddenManuscriptKeys(rawInput, '', privacyErrors, new WeakSet<object>());
    if (privacyErrors.length > 0) {
      return failure(privacyErrors);
    }

    const errors: ValidationError[] = [];
    if (!isRecord(rawInput)) {
      return failure([{ path: 'input', message: 'Expected an object.' }]);
    }
    rejectUnknownKeys(rawInput, ELIGIBILITY_TOP_KEYS, '', errors);

    const opportunityId = rawInput['opportunityId'];
    if (typeof opportunityId !== 'string' || opportunityId.trim() === '') {
      errors.push({ path: 'opportunityId', message: 'Expected a non-empty opportunityId.' });
    }
    const asOf = parseRequiredAsOf(rawInput, errors);
    const maxEvidenceAgeDays = parseOptionalMaxAge(rawInput, errors);
    const normalizedAuthor = normalizeEligibilityAuthor(rawInput['author'], errors);

    if (
      errors.length > 0 ||
      typeof opportunityId !== 'string' ||
      asOf === undefined ||
      maxEvidenceAgeDays === undefined ||
      normalizedAuthor === undefined
    ) {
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
      author: normalizedAuthor,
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
    required: ['opportunityIds', 'work', 'asOf'],
    additionalProperties: false,
    properties: {
      opportunityIds: { type: 'array', items: { type: 'string' } },
      asOf: {
        type: 'string',
        description: 'Explicit ISO 8601 evaluation instant required for deterministic evaluation.',
      },
      maxEvidenceAgeDays: {
        type: 'integer',
        description: 'Maximum acceptable evidence age in days (defaults to 90 when omitted).',
      },
      work: {
        type: 'object',
        required: ['budget'],
        additionalProperties: false,
        properties: {
          wordCount: {
            type: 'integer',
            description: 'Locally computed non-negative integer word count. Omit when unknown.',
          },
          simultaneousSubmissionsAllowed: {
            type: 'boolean',
            description: 'Whether simultaneous submissions are allowed. Omit when unknown.',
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
    const privacyErrors: ValidationError[] = [];
    rejectForbiddenManuscriptKeys(rawInput, '', privacyErrors, new WeakSet<object>());
    if (privacyErrors.length > 0) {
      return failure(privacyErrors);
    }

    const errors: ValidationError[] = [];
    if (!isRecord(rawInput)) {
      return failure([{ path: 'input', message: 'Expected an object.' }]);
    }
    rejectUnknownKeys(rawInput, SCHEDULER_TOP_KEYS, '', errors);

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
    const asOf = parseRequiredAsOf(rawInput, errors);
    const maxEvidenceAgeDays = parseOptionalMaxAge(rawInput, errors);
    const normalizedWork = normalizeSchedulerWork(rawInput['work'], errors);

    if (
      errors.length > 0 ||
      opportunityIds === undefined ||
      asOf === undefined ||
      maxEvidenceAgeDays === undefined ||
      normalizedWork === undefined
    ) {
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
      work: normalizedWork,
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
