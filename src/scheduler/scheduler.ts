/** Deterministic evidence-based submission scheduling. */
import type { Opportunity } from '../domain/opportunity';
import { isIsoInstant, parseHttpUrl, validateOpportunity } from '../domain/validation';
import type { ValidationError } from '../domain/validation';

export type ScheduleEvidenceField =
  'status' | 'deadline' | 'fee' | 'simultaneousSubmissions' | 'responseTimeDays';
export interface SchedulerWorkAttributes {
  readonly wordCount: number | null;
  readonly simultaneousSubmissionsAllowed: boolean | null;
  readonly budget: { readonly amount: number; readonly currency: string };
}
export interface SchedulerEvidence {
  readonly opportunityId: string;
  readonly field: ScheduleEvidenceField;
  readonly value: unknown;
  readonly sourceUrl: string;
  readonly excerpt: string;
  readonly verifiedAt: string;
  readonly sourceType:
    'official_guidelines' | 'official_faq' | 'official_submission_page' | 'secondary_reference';
  readonly status: 'verified' | 'needs_review' | 'stale' | 'disputed';
}
export interface SchedulerInput {
  readonly work: unknown;
  readonly opportunities: unknown;
  readonly evidence: unknown;
  readonly asOf: string;
  readonly maxEvidenceAgeDays: number;
}
export interface ScheduledSubmission {
  readonly opportunityId: string;
  readonly title: string;
  readonly order: number;
  readonly plannedAt: string;
  readonly fee: number;
  readonly currency: string;
  readonly evidence: readonly {
    readonly field: ScheduleEvidenceField;
    readonly sourceUrl: string;
    readonly excerpt: string;
    readonly verifiedAt: string;
  }[];
  readonly assumptions: readonly string[];
}
export interface UnscheduledSubmission {
  readonly opportunityId: string;
  readonly title: string;
  readonly reason: string;
}
export interface SubmissionSchedule {
  readonly scheduled: readonly ScheduledSubmission[];
  readonly unscheduled: readonly UnscheduledSubmission[];
  readonly budgetUsed: number;
  readonly budgetRemaining: number;
  readonly currency: string;
}
export type SchedulerResult =
  | { readonly ok: true; readonly value: SubmissionSchedule }
  | { readonly ok: false; readonly errors: readonly ValidationError[] };

const FIELDS: readonly ScheduleEvidenceField[] = [
  'status',
  'deadline',
  'fee',
  'simultaneousSubmissions',
  'responseTimeDays',
];
const SOURCE_TYPES: readonly SchedulerEvidence['sourceType'][] = [
  'official_guidelines',
  'official_faq',
  'official_submission_page',
  'secondary_reference',
];
const WORK_KEYS = new Set(['wordCount', 'simultaneousSubmissionsAllowed', 'budget']);
const EVIDENCE_KEYS = new Set([
  'opportunityId',
  'field',
  'value',
  'sourceUrl',
  'excerpt',
  'verifiedAt',
  'sourceType',
  'status',
]);
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function push(errors: ValidationError[], path: string, message: string): void {
  errors.push({ path, message });
}
function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function parseWork(input: unknown, errors: ValidationError[]): SchedulerWorkAttributes | undefined {
  if (!isRecord(input)) {
    push(errors, 'work', 'Expected a work and budget object.');
    return undefined;
  }
  for (const key of Object.keys(input))
    if (!WORK_KEYS.has(key)) push(errors, `work.${key}`, 'Unknown scheduler input field.');
  const words = input['wordCount'];
  if (words !== null && (typeof words !== 'number' || !Number.isInteger(words) || words < 0))
    push(errors, 'work.wordCount', 'Expected a non-negative integer or null.');
  const simultaneous = input['simultaneousSubmissionsAllowed'];
  if (simultaneous !== null && typeof simultaneous !== 'boolean')
    push(errors, 'work.simultaneousSubmissionsAllowed', 'Expected a boolean or null.');
  const budget = input['budget'];
  if (
    !isRecord(budget) ||
    typeof budget['amount'] !== 'number' ||
    !Number.isFinite(budget['amount']) ||
    budget['amount'] < 0 ||
    typeof budget['currency'] !== 'string' ||
    !/^[A-Za-z]{3}$/.test(budget['currency'])
  )
    push(errors, 'work.budget', 'Expected a non-negative amount and ISO-4217 currency.');
  if (
    errors.length > 0 ||
    !isRecord(budget) ||
    typeof budget['amount'] !== 'number' ||
    typeof budget['currency'] !== 'string'
  )
    return undefined;
  return {
    wordCount: typeof words === 'number' ? words : null,
    simultaneousSubmissionsAllowed: typeof simultaneous === 'boolean' ? simultaneous : null,
    budget: { amount: budget['amount'], currency: budget['currency'].toUpperCase() },
  };
}

function parseEvidence(
  input: unknown,
  asOf: string,
  errors: ValidationError[],
): SchedulerEvidence[] {
  if (!Array.isArray(input)) {
    push(errors, 'evidence', 'Expected an array of evidence records.');
    return [];
  }
  const out: SchedulerEvidence[] = [];
  input.forEach((raw, index) => {
    const path = `evidence[${index}]`;
    if (!isRecord(raw)) {
      push(errors, path, 'Expected an object.');
      return;
    }
    for (const key of Object.keys(raw))
      if (!EVIDENCE_KEYS.has(key)) push(errors, `${path}.${key}`, 'Unknown evidence property.');
    const id = raw['opportunityId'];
    const fieldRaw = raw['field'];
    const field =
      typeof fieldRaw === 'string' ? FIELDS.find((candidate) => candidate === fieldRaw) : undefined;
    const url = raw['sourceUrl'];
    const excerpt = raw['excerpt'];
    const verifiedAt = raw['verifiedAt'];
    const sourceTypeRaw = raw['sourceType'];
    const sourceType =
      typeof sourceTypeRaw === 'string'
        ? SOURCE_TYPES.find((candidate) => candidate === sourceTypeRaw)
        : undefined;
    const status = raw['status'];
    if (typeof id !== 'string' || id.trim() === '')
      push(errors, `${path}.opportunityId`, 'Expected a non-empty opportunity id.');
    if (field === undefined) push(errors, `${path}.field`, 'Unsupported scheduler evidence field.');
    if (typeof url !== 'string' || parseHttpUrl(url) === undefined)
      push(errors, `${path}.sourceUrl`, 'Expected a valid http(s) URL.');
    if (typeof excerpt !== 'string' || excerpt.trim() === '' || excerpt.length > 500)
      push(
        errors,
        `${path}.excerpt`,
        'Expected a short non-empty excerpt of at most 500 characters.',
      );
    if (typeof verifiedAt !== 'string' || !isIsoInstant(verifiedAt))
      push(errors, `${path}.verifiedAt`, 'Expected a valid ISO 8601 instant.');
    if (sourceType === undefined)
      push(
        errors,
        `${path}.sourceType`,
        'Expected an official source type or secondary_reference.',
      );
    if (
      status !== 'verified' &&
      status !== 'needs_review' &&
      status !== 'stale' &&
      status !== 'disputed'
    )
      push(errors, `${path}.status`, 'Expected verified, needs_review, stale, or disputed.');
    if (
      typeof id !== 'string' ||
      field === undefined ||
      typeof url !== 'string' ||
      typeof excerpt !== 'string' ||
      typeof verifiedAt !== 'string' ||
      sourceType === undefined ||
      (status !== 'verified' &&
        status !== 'needs_review' &&
        status !== 'stale' &&
        status !== 'disputed')
    )
      return;
    if (!isIsoInstant(verifiedAt)) return;
    const days = (Date.parse(asOf) - Date.parse(verifiedAt)) / 86_400_000;
    if (days < 0) {
      push(errors, `${path}.verifiedAt`, 'Evidence cannot be verified after asOf.');
      return;
    }
    out.push({
      opportunityId: id,
      field,
      value: raw['value'],
      sourceUrl: url,
      excerpt,
      verifiedAt,
      sourceType,
      status,
    });
  });
  return out;
}

function responseDaysFor(
  opportunity: Opportunity,
  records: readonly SchedulerEvidence[],
  asOf: string,
  maxAgeDays: number,
): { readonly days: number | null; readonly record?: SchedulerEvidence } {
  const matching = records.filter(
    (item) => item.opportunityId === opportunity.id && item.field === 'responseTimeDays',
  );
  const fresh = matching.filter(
    (item) =>
      item.status === 'verified' &&
      item.sourceType !== 'secondary_reference' &&
      (Date.parse(asOf) - Date.parse(item.verifiedAt)) / 86_400_000 <= maxAgeDays,
  );
  const first = fresh[0];
  if (
    first === undefined ||
    typeof first.value !== 'number' ||
    !Number.isInteger(first.value) ||
    first.value <= 0
  )
    return { days: null };
  if (
    matching.some((item) => item.status === 'disputed' || item.status === 'needs_review') ||
    !fresh.every((item) => sameValue(item.value, first.value))
  )
    return { days: null };
  return { days: first.value, record: first };
}

function evidenceFor(
  opportunity: Opportunity,
  field: ScheduleEvidenceField,
  expected: unknown,
  records: readonly SchedulerEvidence[],
  asOf: string,
  maxAgeDays: number,
): { readonly valid: boolean; readonly record?: SchedulerEvidence; readonly reason?: string } {
  const relevant = records.filter(
    (item) => item.opportunityId === opportunity.id && item.field === field,
  );
  if (relevant.length === 0) return { valid: false, reason: `Missing official ${field} evidence.` };
  const validRecords = relevant.filter(
    (item) =>
      item.status === 'verified' &&
      item.sourceType !== 'secondary_reference' &&
      (Date.parse(asOf) - Date.parse(item.verifiedAt)) / 86_400_000 <= maxAgeDays,
  );
  if (
    relevant.some((item) => item.status === 'disputed') ||
    (validRecords.length > 0 &&
      relevant.some(
        (item) => item.status === 'verified' && !sameValue(item.value, validRecords[0]?.value),
      ))
  )
    return { valid: false, reason: `Conflicting or disputed ${field} evidence.` };
  if (relevant.some((item) => item.status === 'needs_review'))
    return {
      valid: false,
      reason: `Evidence for ${field} requires manual review and cannot be scheduled.`,
    };
  if (validRecords.length === 0)
    return { valid: false, reason: `No fresh verified ${field} evidence.` };
  const first = validRecords[0];
  if (first === undefined) return { valid: false, reason: `No fresh verified ${field} evidence.` };
  if (!validRecords.every((item) => sameValue(item.value, first.value)))
    return { valid: false, reason: `Conflicting ${field} evidence.` };
  if (!sameValue(first.value, expected))
    return {
      valid: false,
      reason: `${field} evidence does not match the validated opportunity record.`,
    };
  return { valid: true, record: first };
}

interface Candidate {
  readonly opportunity: Opportunity;
  readonly fee: number;
  readonly currency: string;
  readonly closeTime: number;
  readonly responseDays: number | null;
  readonly evidence: readonly SchedulerEvidence[];
  readonly assumptions: readonly string[];
}

/**
 * Build a repeatable schedule using only fresh verified facts. Sorts by known
 * closing time (earliest first), then fee, then stable id. Complexity is
 * O(n log n + n*m) where n is opportunities and m is evidence records.
 */
export function scheduleSubmissions(input: unknown): SchedulerResult {
  const errors: ValidationError[] = [];
  if (!isRecord(input))
    return {
      ok: false,
      errors: [{ path: 'input', message: 'Expected a scheduler input object.' }],
    };
  const allowed = new Set(['work', 'opportunities', 'evidence', 'asOf', 'maxEvidenceAgeDays']);
  for (const key of Object.keys(input))
    if (!allowed.has(key)) push(errors, key, 'Unknown scheduler input field.');
  const asOf = input['asOf'];
  const maxAge = input['maxEvidenceAgeDays'];
  if (typeof asOf !== 'string' || !isIsoInstant(asOf))
    push(errors, 'asOf', 'Expected a valid ISO 8601 instant.');
  if (typeof maxAge !== 'number' || !Number.isInteger(maxAge) || maxAge < 0)
    push(errors, 'maxEvidenceAgeDays', 'Expected a non-negative integer.');
  const work = parseWork(input['work'], errors);
  const rawOpportunities = input['opportunities'];
  const opportunities: Opportunity[] = [];
  if (!Array.isArray(rawOpportunities)) push(errors, 'opportunities', 'Expected an array.');
  else
    rawOpportunities.forEach((raw, index) => {
      const validated = validateOpportunity(raw);
      if (!validated.ok)
        validated.errors.forEach((error) =>
          push(errors, `opportunities[${index}].${error.path}`, error.message),
        );
      else opportunities.push(validated.value);
    });
  const ids = new Set<string>();
  opportunities.forEach((opportunity, index) => {
    if (ids.has(opportunity.id))
      push(errors, `opportunities[${index}].id`, `Duplicate opportunity id: ${opportunity.id}.`);
    ids.add(opportunity.id);
  });
  const evidence =
    typeof asOf === 'string' && isIsoInstant(asOf)
      ? parseEvidence(input['evidence'], asOf, errors)
      : [];
  if (
    errors.length > 0 ||
    work === undefined ||
    typeof asOf !== 'string' ||
    typeof maxAge !== 'number'
  )
    return { ok: false, errors };

  const candidates: Candidate[] = [];
  const unscheduled: UnscheduledSubmission[] = [];
  for (const opportunity of opportunities) {
    if (opportunity.wordCount.kind === 'unknown') {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason:
          'Word-count limits are unknown; conservative scheduling requires manual verification.',
      });
      continue;
    }
    if (
      work.wordCount === null &&
      (opportunity.wordCount.min !== null || opportunity.wordCount.max !== null)
    ) {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: 'The work word count is unknown, so known word-count limits cannot be checked.',
      });
      continue;
    }
    if (
      work.wordCount !== null &&
      ((opportunity.wordCount.min !== null && work.wordCount < opportunity.wordCount.min) ||
        (opportunity.wordCount.max !== null && work.wordCount > opportunity.wordCount.max))
    ) {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: 'The work word count violates the opportunity’s verified bounds.',
      });
      continue;
    }
    const statusCheck = evidenceFor(
      opportunity,
      'status',
      opportunity.status,
      evidence,
      asOf,
      maxAge,
    );
    const feeCheck = evidenceFor(opportunity, 'fee', opportunity.fee, evidence, asOf, maxAge);
    const policyCheck = evidenceFor(
      opportunity,
      'simultaneousSubmissions',
      opportunity.simultaneousSubmissions,
      evidence,
      asOf,
      maxAge,
    );
    const deadlineCheck =
      opportunity.deadline.kind === 'known'
        ? evidenceFor(opportunity, 'deadline', opportunity.deadline, evidence, asOf, maxAge)
        : { valid: false, reason: 'Closing time is unknown.' };
    if (!statusCheck.valid) {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: statusCheck.reason ?? 'Unable to verify current status.',
      });
      continue;
    }
    if (opportunity.status !== 'open') {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: 'Opportunity is not currently open.',
      });
      continue;
    }
    if (!feeCheck.valid) {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: feeCheck.reason ?? 'Unable to verify fee.',
      });
      continue;
    }
    if (opportunity.fee.kind !== 'known') {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: 'Fee is unknown; conservative budget handling excludes it.',
      });
      continue;
    }
    if (opportunity.fee.currency !== work.budget.currency) {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: 'Fee currency differs from budget; no conversion rate is assumed.',
      });
      continue;
    }
    if (
      opportunity.deadline.kind === 'known' &&
      Date.parse(opportunity.deadline.at) <= Date.parse(asOf)
    ) {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: 'Submission deadline has passed.',
      });
      continue;
    }
    if (opportunity.deadline.kind === 'known' && !deadlineCheck.valid) {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: deadlineCheck.reason ?? 'Unable to verify closing time.',
      });
      continue;
    }
    if (!policyCheck.valid) {
      unscheduled.push({
        opportunityId: opportunity.id,
        title: opportunity.title,
        reason: policyCheck.reason ?? 'Unable to verify simultaneous-submission policy.',
      });
      continue;
    }
    const responseEvidence = responseDaysFor(opportunity, evidence, asOf, maxAge);
    const responseDays = responseEvidence.days;
    const assumptions =
      opportunity.deadline.kind === 'unknown'
        ? [
            'Closing time is unknown; conservatively planned at the supplied asOf time without inventing a deadline.',
          ]
        : [];
    candidates.push({
      opportunity,
      fee: opportunity.fee.amount,
      currency: opportunity.fee.currency,
      closeTime:
        opportunity.deadline.kind === 'known'
          ? Date.parse(opportunity.deadline.at)
          : Number.POSITIVE_INFINITY,
      responseDays,
      evidence: [
        statusCheck.record,
        feeCheck.record,
        policyCheck.record,
        ...(deadlineCheck.valid ? [deadlineCheck.record] : []),
        ...(responseEvidence.record !== undefined ? [responseEvidence.record] : []),
      ].filter((item): item is SchedulerEvidence => item !== undefined),
      assumptions,
    });
  }
  candidates.sort(
    (a, b) =>
      a.closeTime - b.closeTime ||
      a.fee - b.fee ||
      a.opportunity.id.localeCompare(b.opportunity.id),
  );

  const scheduled: ScheduledSubmission[] = [];
  let budgetUsed = 0;
  let cursor = Date.parse(asOf);
  const previouslyScheduled: Candidate[] = [];
  for (const candidate of candidates) {
    const policy = candidate.opportunity.simultaneousSubmissions;
    if (
      policy === 'unknown' ||
      policy === 'conditional' ||
      work.simultaneousSubmissionsAllowed === null
    ) {
      unscheduled.push({
        opportunityId: candidate.opportunity.id,
        title: candidate.opportunity.title,
        reason:
          'Simultaneous-submission constraints are unknown or conditional; conservative scheduling excludes this opportunity.',
      });
      continue;
    }
    const mustSequence =
      work.simultaneousSubmissionsAllowed === false ||
      policy === 'disallowed' ||
      previouslyScheduled.some(
        (prior) => prior.opportunity.simultaneousSubmissions === 'disallowed',
      );
    if (mustSequence && previouslyScheduled.length > 0) {
      if (previouslyScheduled.some((prior) => prior.responseDays === null)) {
        unscheduled.push({
          opportunityId: candidate.opportunity.id,
          title: candidate.opportunity.title,
          reason:
            'No reliable response-time evidence for an earlier submission; cannot safely schedule a non-overlapping submission.',
        });
        continue;
      }
      cursor = Math.max(
        cursor,
        ...previouslyScheduled.map((prior) => {
          const priorSubmission = scheduled.find(
            (submission) => submission.opportunityId === prior.opportunity.id,
          );
          return (
            (priorSubmission === undefined
              ? Date.parse(asOf)
              : Date.parse(priorSubmission.plannedAt)) +
            (prior.responseDays ?? 0) * 86_400_000
          );
        }),
      );
    }
    if (candidate.fee > work.budget.amount - budgetUsed) {
      unscheduled.push({
        opportunityId: candidate.opportunity.id,
        title: candidate.opportunity.title,
        reason: 'Adding the submission would exceed the remaining budget.',
      });
      continue;
    }
    if (candidate.closeTime !== Number.POSITIVE_INFINITY && cursor >= candidate.closeTime) {
      unscheduled.push({
        opportunityId: candidate.opportunity.id,
        title: candidate.opportunity.title,
        reason: 'The next safe submission time would be after its verified closing time.',
      });
      continue;
    }
    const plannedAt = new Date(cursor).toISOString();
    scheduled.push({
      opportunityId: candidate.opportunity.id,
      title: candidate.opportunity.title,
      order: scheduled.length + 1,
      plannedAt,
      fee: candidate.fee,
      currency: candidate.currency,
      evidence: candidate.evidence.map((item) => ({
        field: item.field,
        sourceUrl: item.sourceUrl,
        excerpt: item.excerpt,
        verifiedAt: item.verifiedAt,
      })),
      assumptions: candidate.assumptions,
    });
    budgetUsed += candidate.fee;
    previouslyScheduled.push(candidate);
  }
  return {
    ok: true,
    value: {
      scheduled,
      unscheduled,
      budgetUsed,
      budgetRemaining: work.budget.amount - budgetUsed,
      currency: work.budget.currency,
    },
  };
}
