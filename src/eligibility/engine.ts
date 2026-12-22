/** Deterministic, evidence-bound submission eligibility checks. */
import type { Genre, Opportunity } from '../domain/opportunity';
import { GENRES } from '../domain/opportunity';
import { isIsoInstant, parseHttpUrl, validateOpportunity } from '../domain/validation';
import type { ValidationError } from '../domain/validation';

export type RuleStatus = 'pass' | 'fail' | 'unknown';
export type EligibilityDecision = 'ineligible' | 'eligible' | 'needs-manual-verification';
export type ConclusionBasis = 'explicit-rule' | 'conservative-assumption';

export type EligibilityRuleId =
  | 'genre'
  | 'language'
  | 'minimum-words'
  | 'maximum-words'
  | 'submission-window'
  | 'fee-budget'
  | 'previously-published'
  | 'simultaneous-submissions'
  | 'ai-policy'
  | 'rights-conflict';

export interface AuthorWorkAttributes {
  readonly genre: Genre;
  readonly language: string;
  readonly wordCount: number | null;
  readonly published: boolean | null;
  readonly simultaneousSubmissionsAllowed: boolean | null;
  readonly maximumFee: { readonly amount: number; readonly currency: string } | null;
  readonly aiUse: 'none' | 'used' | 'unknown';
  readonly rightsConstraints: readonly string[];
}

/** A normalized assertion extracted from an official source and manually verified. */
export interface EligibilityEvidence {
  readonly field: string;
  readonly value: unknown;
  readonly sourceUrl: string;
  readonly excerpt: string;
  readonly verifiedAt: string;
  readonly sourceType:
    'official_guidelines' | 'official_faq' | 'official_submission_page' | 'secondary_reference';
  readonly verificationStatus: 'verified' | 'needs_review' | 'stale' | 'disputed';
}

export interface EligibilityInput {
  readonly opportunity: unknown;
  readonly author: unknown;
  readonly evidence: unknown;
  readonly asOf: string;
  readonly maxEvidenceAgeDays: number;
}

export interface EvidenceTrace {
  readonly sourceUrl: string;
  readonly excerpt: string;
  readonly verifiedAt: string;
  readonly ageDays: number;
}

export type EligibilityInputValue =
  string | number | boolean | null | readonly (string | number | boolean | null)[];

export interface EligibilityRuleResult {
  readonly ruleId: EligibilityRuleId;
  readonly status: RuleStatus;
  readonly explanation: string;
  readonly inputValues: Readonly<Record<string, EligibilityInputValue>>;
  readonly officialSourceUrl: string | null;
  readonly excerpt: string | null;
  readonly verificationTime: string | null;
  readonly evidenceFreshnessDays: number | null;
  readonly basis: ConclusionBasis;
  readonly supportingEvidence: readonly EvidenceTrace[];
}

export interface EligibilityReport {
  readonly opportunityId: string;
  readonly decision: EligibilityDecision;
  readonly rules: readonly EligibilityRuleResult[];
}

export type EligibilityResult =
  | { readonly ok: true; readonly value: EligibilityReport }
  | { readonly ok: false; readonly errors: readonly ValidationError[] };

interface ParsedEvidence extends EligibilityEvidence {
  readonly value: unknown;
  readonly ageDays: number;
}

const EVIDENCE_FIELDS: readonly string[] = [
  'genres',
  'languages',
  'wordCount',
  'deadline',
  'status',
  'fee',
  'previouslyPublished',
  'simultaneousSubmissions',
  'aiPolicy',
  'rights',
];
const SOURCE_TYPES: readonly EligibilityEvidence['sourceType'][] = [
  'official_guidelines',
  'official_faq',
  'official_submission_page',
  'secondary_reference',
];
const VERIFICATION_STATUSES: readonly EligibilityEvidence['verificationStatus'][] = [
  'verified',
  'needs_review',
  'stale',
  'disputed',
];
const AI_USE_VALUES: readonly AuthorWorkAttributes['aiUse'][] = ['none', 'used', 'unknown'];
const AUTHOR_KEYS = new Set([
  'genre',
  'language',
  'wordCount',
  'published',
  'simultaneousSubmissionsAllowed',
  'maximumFee',
  'aiUse',
  'rightsConstraints',
]);
const EVIDENCE_KEYS = new Set([
  'field',
  'value',
  'sourceUrl',
  'excerpt',
  'verifiedAt',
  'sourceType',
  'verificationStatus',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
function add(errors: ValidationError[], path: string, message: string): void {
  errors.push({ path, message });
}
function validEnum<T extends string>(value: unknown, values: readonly T[]): value is T {
  return typeof value === 'string' && values.some((candidate) => candidate === value);
}
function equalFact(left: unknown, right: unknown): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}

function parseAuthor(input: unknown, errors: ValidationError[]): AuthorWorkAttributes | undefined {
  if (!isRecord(input)) {
    add(errors, 'author', 'Expected an author work-attributes object.');
    return undefined;
  }
  for (const key of Object.keys(input))
    if (!AUTHOR_KEYS.has(key)) add(errors, `author.${key}`, 'Unknown author constraint.');
  const genre = input['genre'];
  const language = input['language'];
  let genreValue: Genre | undefined;
  if (validEnum(genre, GENRES)) genreValue = genre;
  else add(errors, 'author.genre', `Expected one of [${GENRES.join(', ')}].`);
  const wordCount = input['wordCount'];
  const published = input['published'];
  const simultaneous = input['simultaneousSubmissionsAllowed'];
  const maxFee = input['maximumFee'];
  const aiUse = input['aiUse'];
  const rights = input['rightsConstraints'];
  if (typeof language !== 'string' || language.trim() === '')
    add(errors, 'author.language', 'Expected a non-empty language identifier.');
  if (
    wordCount !== null &&
    (typeof wordCount !== 'number' || !Number.isInteger(wordCount) || wordCount < 0)
  )
    add(errors, 'author.wordCount', 'Expected a non-negative integer or null (unknown).');
  if (published !== null && typeof published !== 'boolean')
    add(errors, 'author.published', 'Expected a boolean or null (unknown).');
  if (simultaneous !== null && typeof simultaneous !== 'boolean')
    add(errors, 'author.simultaneousSubmissionsAllowed', 'Expected a boolean or null (unknown).');
  let maximumFee: AuthorWorkAttributes['maximumFee'] = null;
  if (maxFee === null) maximumFee = null;
  else if (
    !isRecord(maxFee) ||
    typeof maxFee['amount'] !== 'number' ||
    !Number.isFinite(maxFee['amount']) ||
    maxFee['amount'] < 0 ||
    typeof maxFee['currency'] !== 'string' ||
    !/^[A-Za-z]{3}$/.test(maxFee['currency'])
  ) {
    add(
      errors,
      'author.maximumFee',
      'Expected null or { amount: non-negative number, currency: ISO-4217 code }.',
    );
  } else maximumFee = { amount: maxFee['amount'], currency: maxFee['currency'].toUpperCase() };
  const aiUseValue = AI_USE_VALUES.find((candidate) => candidate === aiUse);
  if (aiUseValue === undefined) add(errors, 'author.aiUse', 'Expected none, used, or unknown.');
  let rightsConstraints: string[] | undefined;
  if (
    !Array.isArray(rights) ||
    !rights.every((entry: unknown) => typeof entry === 'string' && entry.trim() !== '')
  )
    add(
      errors,
      'author.rightsConstraints',
      'Expected an array of non-empty right/rights constraints.',
    );
  else rightsConstraints = rights;
  if (
    errors.length > 0 ||
    genreValue === undefined ||
    typeof language !== 'string' ||
    aiUseValue === undefined ||
    rightsConstraints === undefined ||
    maximumFee === undefined
  )
    return undefined;
  return {
    genre: genreValue,
    language,
    wordCount: typeof wordCount === 'number' ? wordCount : null,
    published: typeof published === 'boolean' ? published : null,
    simultaneousSubmissionsAllowed: typeof simultaneous === 'boolean' ? simultaneous : null,
    maximumFee,
    aiUse: aiUseValue,
    rightsConstraints,
  };
}

function parseEvidence(input: unknown, asOf: string, errors: ValidationError[]): ParsedEvidence[] {
  if (!Array.isArray(input)) {
    add(errors, 'evidence', 'Expected an array of normalized source assertions.');
    return [];
  }
  const parsed: ParsedEvidence[] = [];
  input.forEach((entry, index) => {
    const path = `evidence[${index}]`;
    if (!isRecord(entry)) {
      add(errors, path, 'Expected an object.');
      return;
    }
    for (const key of Object.keys(entry))
      if (!EVIDENCE_KEYS.has(key)) add(errors, `${path}.${key}`, 'Unknown evidence field.');
    const field = entry['field'];
    const value = entry['value'];
    const sourceUrl = entry['sourceUrl'];
    const excerpt = entry['excerpt'];
    const verifiedAt = entry['verifiedAt'];
    const sourceType = entry['sourceType'];
    const verificationStatus = entry['verificationStatus'];
    if (!validEnum(field, EVIDENCE_FIELDS))
      add(errors, `${path}.field`, 'Unsupported evidence claim field.');
    if (
      sourceUrl === undefined ||
      typeof sourceUrl !== 'string' ||
      parseHttpUrl(sourceUrl) === undefined
    )
      add(errors, `${path}.sourceUrl`, 'Expected a valid http(s) URL.');
    if (typeof excerpt !== 'string' || excerpt.trim() === '' || excerpt.length > 500)
      add(
        errors,
        `${path}.excerpt`,
        'Expected a short non-empty excerpt (maximum 500 characters).',
      );
    if (typeof verifiedAt !== 'string' || !isIsoInstant(verifiedAt))
      add(errors, `${path}.verifiedAt`, 'Expected a valid ISO 8601 instant.');
    if (!validEnum(sourceType, SOURCE_TYPES))
      add(errors, `${path}.sourceType`, 'Unsupported source type.');
    if (!validEnum(verificationStatus, VERIFICATION_STATUSES))
      add(errors, `${path}.verificationStatus`, 'Unsupported verification status.');
    if (
      !validEnum(field, EVIDENCE_FIELDS) ||
      typeof sourceUrl !== 'string' ||
      typeof excerpt !== 'string' ||
      typeof verifiedAt !== 'string' ||
      !validEnum(sourceType, SOURCE_TYPES) ||
      !validEnum(verificationStatus, VERIFICATION_STATUSES)
    )
      return;
    const ageDays = Math.floor((Date.parse(asOf) - Date.parse(verifiedAt)) / 86_400_000);
    if (ageDays < 0) {
      add(errors, `${path}.verifiedAt`, 'Evidence verification time cannot be after asOf.');
      return;
    }
    parsed.push({
      field,
      value,
      sourceUrl,
      excerpt,
      verifiedAt,
      sourceType,
      verificationStatus,
      ageDays,
    });
  });
  return parsed;
}

function traceFor(
  field: string,
  expected: unknown,
  evidence: readonly ParsedEvidence[],
): {
  traces: readonly EvidenceTrace[];
  state: 'usable' | 'missing' | 'needs_review' | 'stale' | 'conflict' | 'mismatch';
} {
  const records = evidence.filter((item) => item.field === field);
  if (records.length === 0) return { traces: [], state: 'missing' };
  const traces = records.map(({ sourceUrl, excerpt, verifiedAt, ageDays }) => ({
    sourceUrl,
    excerpt,
    verifiedAt,
    ageDays,
  }));
  if (records.some((item) => item.verificationStatus === 'disputed'))
    return { traces, state: 'conflict' };
  if (records.some((item) => item.verificationStatus === 'needs_review'))
    return { traces, state: 'needs_review' };
  const official = records.filter(
    (item) => item.sourceType !== 'secondary_reference' && item.verificationStatus === 'verified',
  );
  if (
    official.length === 0 ||
    records.some((item) => item.verificationStatus === 'stale' || item.ageDays < 0)
  )
    return { traces, state: 'stale' };
  if (official.some((item) => !equalFact(item.value, official[0]?.value)))
    return { traces, state: 'conflict' };
  if (!equalFact(official[0]?.value, expected)) return { traces, state: 'mismatch' };
  return { traces, state: 'usable' };
}

function result(
  ruleId: EligibilityRuleId,
  status: RuleStatus,
  explanation: string,
  inputValues: EligibilityRuleResult['inputValues'],
  trace: EvidenceTrace | undefined,
  basis: ConclusionBasis = 'explicit-rule',
): EligibilityRuleResult {
  return {
    ruleId,
    status,
    explanation,
    inputValues,
    officialSourceUrl: trace?.sourceUrl ?? null,
    excerpt: trace?.excerpt ?? null,
    verificationTime: trace?.verifiedAt ?? null,
    evidenceFreshnessDays: trace?.ageDays ?? null,
    basis: status === 'unknown' ? 'conservative-assumption' : basis,
    supportingEvidence: trace === undefined ? [] : [trace],
  };
}

function evidenceStateMessage(state: string): string {
  switch (state) {
    case 'missing':
      return 'No source evidence supports this rule.';
    case 'needs_review':
      return 'Evidence requires manual review and cannot be treated as verified.';
    case 'stale':
      return 'Evidence is stale, disputed, or not from an official source.';
    case 'conflict':
      return 'Official evidence contains conflicting or disputed normalized facts.';
    case 'mismatch':
      return 'Normalized source evidence does not match the validated opportunity record.';
    default:
      return '';
  }
}

function checkedRightsRule(
  author: AuthorWorkAttributes,
  opportunity: Opportunity,
  evidence: readonly ParsedEvidence[],
  maxAgeDays: number,
): EligibilityRuleResult {
  const records = evidence.filter((item) => item.field === 'rights');
  const fresh = records.filter(
    (item) =>
      item.sourceType !== 'secondary_reference' &&
      item.verificationStatus === 'verified' &&
      item.ageDays <= maxAgeDays,
  );
  const first = fresh[0];
  const inputValues = {
    authorRightsConstraints: author.rightsConstraints,
    opportunityRights: opportunity.rightsSummary,
  };
  if (records.some((item) => item.verificationStatus === 'needs_review')) {
    return result(
      'rights-conflict',
      'unknown',
      'Rights evidence requires manual review and cannot be treated as verified.',
      inputValues,
      records[0],
    );
  }
  if (records.some((item) => item.verificationStatus === 'stale')) {
    return result(
      'rights-conflict',
      'unknown',
      'Rights evidence is stale and cannot be treated as verified.',
      inputValues,
      records[0],
    );
  }
  if (
    first === undefined ||
    !isRecord(first.value) ||
    first.value['summary'] !== opportunity.rightsSummary ||
    !Array.isArray(first.value['unavailableRights']) ||
    first.value['unavailableRights'].length === 0 ||
    !first.value['unavailableRights'].every(
      (value: unknown) => typeof value === 'string' && value.trim() !== '',
    )
  ) {
    return result(
      'rights-conflict',
      'unknown',
      'No fresh normalized rights evidence matching the opportunity record is available.',
      inputValues,
      first,
    );
  }
  if (
    records.some((item) => item.verificationStatus === 'disputed') ||
    !fresh.every((item) => equalFact(item.value, first.value))
  ) {
    return result(
      'rights-conflict',
      'unknown',
      'Official rights evidence is conflicting or disputed.',
      inputValues,
      first,
    );
  }
  const unavailableRights = first.value['unavailableRights'];
  if (!Array.isArray(unavailableRights))
    return result(
      'rights-conflict',
      'unknown',
      'Rights evidence is malformed.',
      inputValues,
      first,
    );
  const conflicts = author.rightsConstraints.filter((constraint) =>
    unavailableRights.includes(constraint),
  );
  return conflicts.length > 0
    ? result(
        'rights-conflict',
        'fail',
        `Publisher terms conflict with: ${conflicts.join(', ')}.`,
        inputValues,
        first,
      )
    : result(
        'rights-conflict',
        'pass',
        'No declared rights constraint conflicts with the normalized publisher terms.',
        inputValues,
        first,
      );
}

function findFreshTrace(
  field: string,
  state: ReturnType<typeof traceFor>,
  evidence: readonly ParsedEvidence[],
  maxAgeDays: number,
): EvidenceTrace | undefined {
  return state.traces.find((trace) => {
    const item = evidence.find(
      (candidate) => candidate.sourceUrl === trace.sourceUrl && candidate.field === field,
    );
    return (
      item !== undefined &&
      item.ageDays <= maxAgeDays &&
      item.verificationStatus === 'verified' &&
      item.sourceType !== 'secondary_reference'
    );
  });
}

function checkedWindowRule(
  opportunity: Opportunity,
  asOf: string,
  evidence: readonly ParsedEvidence[],
  maxAgeDays: number,
): EligibilityRuleResult {
  const statusState = traceFor('status', opportunity.status, evidence);
  const deadlineState = traceFor('deadline', opportunity.deadline, evidence);
  const statusTrace = findFreshTrace('status', statusState, evidence, maxAgeDays);
  const deadlineTrace = findFreshTrace('deadline', deadlineState, evidence, maxAgeDays);
  const traces = [statusTrace, deadlineTrace].filter(
    (trace): trace is EvidenceTrace => trace !== undefined,
  );
  const primary = deadlineTrace ?? statusTrace;
  let status: RuleStatus = 'unknown';
  let explanation = 'Current status and deadline both require fresh official evidence.';
  if (statusState.state !== 'usable' || statusTrace === undefined)
    explanation = evidenceStateMessage(statusState.state);
  else if (opportunity.status === 'unknown') {
    explanation = 'The opportunity’s current status is unknown.';
  } else if (opportunity.status !== 'open') {
    status = 'fail';
    explanation = 'The opportunity is not currently open.';
  } else if (deadlineState.state !== 'usable' || deadlineTrace === undefined)
    explanation = evidenceStateMessage(deadlineState.state);
  else if (opportunity.deadline.kind !== 'known') explanation = 'The closing time is unknown.';
  else if (Date.parse(opportunity.deadline.at) <= Date.parse(asOf)) {
    status = 'fail';
    explanation = 'The verified submission deadline has passed.';
  } else {
    status = 'pass';
    explanation =
      'The verified opportunity status is open and its verified deadline is in the future.';
  }
  return {
    ...result(
      'submission-window',
      status,
      explanation,
      {
        status: opportunity.status,
        deadline: opportunity.deadline.kind === 'known' ? opportunity.deadline.at : null,
        asOf,
      },
      primary,
    ),
    supportingEvidence: traces,
  };
}

function checkedRule(
  ruleId: EligibilityRuleId,
  field: string,
  fact: unknown,
  inputValues: EligibilityRuleResult['inputValues'],
  evidence: readonly ParsedEvidence[],
  maxAgeDays: number,
  decide: (value: unknown) => { status: RuleStatus; explanation: string },
): EligibilityRuleResult {
  const state = traceFor(field, fact, evidence);
  const selected = state.traces.find((trace) => {
    const item = evidence.find(
      (candidate) => candidate.sourceUrl === trace.sourceUrl && candidate.field === field,
    );
    return (
      item !== undefined &&
      item.ageDays <= maxAgeDays &&
      item.verificationStatus === 'verified' &&
      item.sourceType !== 'secondary_reference'
    );
  });
  if (state.state !== 'usable' || selected === undefined) {
    return result(
      ruleId,
      'unknown',
      state.state === 'usable'
        ? 'Evidence exceeds the configured freshness window.'
        : evidenceStateMessage(state.state),
      inputValues,
      selected,
    );
  }
  const decision = decide(fact);
  return result(ruleId, decision.status, decision.explanation, inputValues, selected);
}

/**
 * Validate and evaluate an opportunity without requiring manuscript text.
 * Every fact-based conclusion requires fresh official normalized evidence.
 */
export function evaluateEligibility(input: unknown): EligibilityResult {
  const errors: ValidationError[] = [];
  if (!isRecord(input))
    return { ok: false, errors: [{ path: 'input', message: 'Expected an object.' }] };
  const allowedKeys = new Set(['opportunity', 'author', 'evidence', 'asOf', 'maxEvidenceAgeDays']);
  for (const key of Object.keys(input))
    if (!allowedKeys.has(key)) add(errors, key, 'Unknown eligibility input field.');
  const asOf = input['asOf'];
  const maxAge = input['maxEvidenceAgeDays'];
  if (typeof asOf !== 'string' || !isIsoInstant(asOf))
    add(errors, 'asOf', 'Expected a valid ISO 8601 instant.');
  if (typeof maxAge !== 'number' || !Number.isInteger(maxAge) || maxAge < 0)
    add(errors, 'maxEvidenceAgeDays', 'Expected a non-negative integer.');
  const opportunityResult = validateOpportunity(input['opportunity']);
  if (!opportunityResult.ok)
    opportunityResult.errors.forEach((error) =>
      add(errors, `opportunity.${error.path}`, error.message),
    );
  const author = parseAuthor(input['author'], errors);
  const evidence =
    typeof asOf === 'string' && isIsoInstant(asOf) && typeof maxAge === 'number'
      ? parseEvidence(input['evidence'], asOf, errors)
      : [];
  if (
    errors.length > 0 ||
    !opportunityResult.ok ||
    author === undefined ||
    typeof asOf !== 'string' ||
    typeof maxAge !== 'number'
  )
    return { ok: false, errors };
  const opportunity: Opportunity = opportunityResult.value;
  const rules: EligibilityRuleResult[] = [];
  const genreTrace = checkedRule(
    'genre',
    'genres',
    opportunity.genres,
    { authorGenre: author.genre, acceptedGenres: opportunity.genres },
    evidence,
    maxAge,
    () =>
      opportunity.genres.includes(author.genre)
        ? { status: 'pass', explanation: `The opportunity accepts ${author.genre}.` }
        : { status: 'fail', explanation: `The opportunity does not list ${author.genre}.` },
  );
  // The evidence binds the record's genre list; membership is then a deterministic local check.
  rules.push(genreTrace);
  rules.push(
    checkedRule(
      'language',
      'languages',
      opportunity.languages,
      { authorLanguage: author.language, acceptedLanguages: opportunity.languages.join(', ') },
      evidence,
      maxAge,
      () =>
        opportunity.languages.includes(author.language)
          ? { status: 'pass', explanation: `The opportunity accepts ${author.language}.` }
          : { status: 'fail', explanation: `The opportunity does not list ${author.language}.` },
    ),
  );
  rules.push(
    checkedRule(
      'minimum-words',
      'wordCount',
      opportunity.wordCount,
      {
        wordCount: author.wordCount,
        minimum: opportunity.wordCount.kind === 'known' ? opportunity.wordCount.min : null,
      },
      evidence,
      maxAge,
      () => {
        if (
          author.wordCount === null ||
          opportunity.wordCount.kind !== 'known' ||
          opportunity.wordCount.min === null
        )
          return {
            status: 'unknown',
            explanation: 'The work word count or minimum word limit is unknown.',
          };
        return author.wordCount >= opportunity.wordCount.min
          ? { status: 'pass', explanation: 'The work meets the minimum word count.' }
          : { status: 'fail', explanation: 'The work is below the minimum word count.' };
      },
    ),
  );
  rules.push(
    checkedRule(
      'maximum-words',
      'wordCount',
      opportunity.wordCount,
      {
        wordCount: author.wordCount,
        maximum: opportunity.wordCount.kind === 'known' ? opportunity.wordCount.max : null,
      },
      evidence,
      maxAge,
      () => {
        if (
          author.wordCount === null ||
          opportunity.wordCount.kind !== 'known' ||
          opportunity.wordCount.max === null
        )
          return {
            status: 'unknown',
            explanation: 'The work word count or maximum word limit is unknown.',
          };
        return author.wordCount <= opportunity.wordCount.max
          ? { status: 'pass', explanation: 'The work is within the maximum word count.' }
          : { status: 'fail', explanation: 'The work exceeds the maximum word count.' };
      },
    ),
  );
  rules.push(checkedWindowRule(opportunity, asOf, evidence, maxAge));
  rules.push(
    checkedRule(
      'fee-budget',
      'fee',
      opportunity.fee,
      {
        fee: opportunity.fee.kind === 'known' ? opportunity.fee.amount : null,
        feeCurrency: opportunity.fee.kind === 'known' ? opportunity.fee.currency : null,
        maximumFee: author.maximumFee?.amount ?? null,
        maximumFeeCurrency: author.maximumFee?.currency ?? null,
      },
      evidence,
      maxAge,
      () => {
        if (opportunity.fee.kind !== 'known' || author.maximumFee === null)
          return { status: 'unknown', explanation: 'The fee or author fee limit is unknown.' };
        if (opportunity.fee.currency !== author.maximumFee.currency)
          return {
            status: 'unknown',
            explanation: 'Fee currencies differ and no exchange-rate conversion is assumed.',
          };
        return opportunity.fee.amount <= author.maximumFee.amount
          ? { status: 'pass', explanation: 'The fee is within the author’s maximum.' }
          : { status: 'fail', explanation: 'The fee exceeds the author’s maximum.' };
      },
    ),
  );
  rules.push(
    checkedRule(
      'previously-published',
      'previouslyPublished',
      opportunity.previouslyPublished,
      {
        workPublished: author.published,
        acceptsPreviouslyPublished:
          opportunity.previouslyPublished.kind === 'known'
            ? opportunity.previouslyPublished.value
            : null,
      },
      evidence,
      maxAge,
      () => {
        if (author.published === null || opportunity.previouslyPublished.kind !== 'known')
          return {
            status: 'unknown',
            explanation: 'Publication history or publisher policy is unknown.',
          };
        return !author.published || opportunity.previouslyPublished.value
          ? { status: 'pass', explanation: 'The work’s publication history is permitted.' }
          : { status: 'fail', explanation: 'Previously published work is not accepted.' };
      },
    ),
  );
  rules.push(
    checkedRule(
      'simultaneous-submissions',
      'simultaneousSubmissions',
      opportunity.simultaneousSubmissions,
      {
        authorAllowsSimultaneous: author.simultaneousSubmissionsAllowed,
        opportunityPolicy: opportunity.simultaneousSubmissions,
      },
      evidence,
      maxAge,
      () => {
        if (
          author.simultaneousSubmissionsAllowed === null ||
          opportunity.simultaneousSubmissions === 'unknown' ||
          opportunity.simultaneousSubmissions === 'conditional'
        )
          return {
            status: 'unknown',
            explanation: 'The simultaneous-submission policy is unknown or conditional.',
          };
        if (
          author.simultaneousSubmissionsAllowed &&
          opportunity.simultaneousSubmissions === 'disallowed'
        )
          return {
            status: 'fail',
            explanation: 'The publisher prohibits simultaneous submissions.',
          };
        return {
          status: 'pass',
          explanation: 'The simultaneous-submission constraints are compatible.',
        };
      },
    ),
  );
  if (author.aiUse !== 'none')
    rules.push(
      checkedRule(
        'ai-policy',
        'aiPolicy',
        opportunity.aiPolicy,
        { aiUse: author.aiUse, policy: opportunity.aiPolicy.status },
        evidence,
        maxAge,
        () => {
          if (author.aiUse === 'unknown')
            return { status: 'unknown', explanation: 'The work’s AI-use status is unknown.' };
          if (
            opportunity.aiPolicy.status === 'unknown' ||
            opportunity.aiPolicy.status === 'conditional'
          )
            return {
              status: 'unknown',
              explanation: 'The AI policy is unknown or conditional and needs manual review.',
            };
          return opportunity.aiPolicy.status === 'allowed'
            ? { status: 'pass', explanation: 'The publisher permits the stated AI use.' }
            : { status: 'fail', explanation: 'The publisher prohibits the stated AI use.' };
        },
      ),
    );
  if (author.rightsConstraints.length > 0)
    rules.push(checkedRightsRule(author, opportunity, evidence, maxAge));
  const decision: EligibilityDecision = rules.some((rule) => rule.status === 'fail')
    ? 'ineligible'
    : rules.every((rule) => rule.status === 'pass')
      ? 'eligible'
      : 'needs-manual-verification';
  return { ok: true, value: { opportunityId: opportunity.id, decision, rules } };
}
