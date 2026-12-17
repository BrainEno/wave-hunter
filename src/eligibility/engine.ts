/**
 * Deterministic submission-eligibility engine.
 *
 * Pure TypeScript: every rule outcome (pass / fail / unknown) is computed by
 * explicit code. No LLM is consulted. Each result carries its rule id, a
 * human-readable explanation, the input values it considered, the official
 * source URL, a short excerpt, the verification time, evidence freshness, and
 * whether the conclusion came from an explicit rule or a conservative
 * assumption.
 *
 * Semantics (see ADR-0005):
 * - A missing rule fact returns unknown (never a default pass).
 * - Stale or disputed evidence returns unknown.
 * - Conflicting official evidence returns unknown.
 * - An explicit violation returns fail.
 * - Pass requires sufficient fresh evidence that the rule is satisfied.
 * - Unknown is never silently ignored: any applicable unknown rule prevents an
 *   overall "eligible" result.
 *
 * The engine never receives manuscript text; it operates on structural
 * attributes only.
 */

import type { Opportunity } from '../domain/opportunity';
import type {
  AuthorAttributes,
  EligibilityInput,
  EligibilityOptions,
  EligibilityReport,
  EvidenceFreshness,
  OverallResult,
  RuleBasis,
  RuleResult,
  RuleStatus,
  ResolvedEvidence,
} from './types';

/** Map an opportunity's verification status to evidence freshness. */
function freshnessOf(opportunity: Opportunity): EvidenceFreshness {
  switch (opportunity.verificationStatus) {
    case 'verified':
      return 'fresh';
    case 'stale':
      return 'stale';
    case 'needs_review':
    case 'disputed':
      return 'unknown';
  }
}

/**
 * Resolve the evidence backing a claim field on the opportunity. Returns
 * `undefined` when no evidence entry claims the field (the rule must then be
 * unknown rather than assuming the fact).
 */
function resolveEvidence(opportunity: Opportunity, field: string): ResolvedEvidence | undefined {
  const entry = opportunity.evidence.find((e) => e.claimFields.includes(field));
  if (entry === undefined) {
    return undefined;
  }
  return {
    sourceUrl: entry.sourceUrl,
    excerpt: entry.excerpt,
    verifiedAt: entry.retrievedAt,
    freshness: freshnessOf(opportunity),
  };
}

/** Whether fresh evidence exists for a field (the only basis for pass/fail). */
function hasFreshEvidence(evidence: ResolvedEvidence | undefined): evidence is ResolvedEvidence {
  return evidence !== undefined && evidence.freshness === 'fresh';
}

interface RuleContext {
  readonly opportunity: Opportunity;
  readonly author: AuthorAttributes;
  readonly now: string;
}

function buildResult(
  ruleId: string,
  status: RuleStatus,
  explanation: string,
  inputValues: Readonly<Record<string, unknown>>,
  evidence: ResolvedEvidence | undefined,
  basis: RuleBasis,
): RuleResult {
  return {
    ruleId,
    status,
    explanation,
    inputValues,
    sourceUrl: evidence?.sourceUrl,
    excerpt: evidence?.excerpt,
    verifiedAt: evidence?.verifiedAt,
    evidenceFreshness: evidence?.freshness ?? 'unknown',
    basis,
  };
}

/**
 * Build an "unknown" result for a rule whose fact lacks fresh, non-conflicting
 * evidence. This is the conservative case: we never assume a missing or stale
 * fact passes.
 */
function unknownResult(
  ruleId: string,
  reason: string,
  inputValues: Readonly<Record<string, unknown>>,
  evidence: ResolvedEvidence | undefined,
): RuleResult {
  return buildResult(ruleId, 'unknown', reason, inputValues, evidence, 'conservative_assumption');
}

/** Rule 1: genre. */
function ruleGenre(ctx: RuleContext): RuleResult {
  const { opportunity, author } = ctx;
  const evidence = resolveEvidence(opportunity, 'genres');
  const inputValues = { opportunityGenres: opportunity.genres, authorGenre: author.genre };
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'genre',
      'Genre acceptance is not backed by fresh, non-conflicting evidence.',
      inputValues,
      evidence,
    );
  }
  const accepted = opportunity.genres.includes(author.genre);
  return buildResult(
    'genre',
    accepted ? 'pass' : 'fail',
    accepted
      ? `Opportunity accepts genres [${opportunity.genres.join(', ')}] and the work is "${author.genre}".`
      : `Opportunity accepts genres [${opportunity.genres.join(', ')}] but the work is "${author.genre}".`,
    inputValues,
    evidence,
    'rule',
  );
}

/** Rule 2: language. */
function ruleLanguage(ctx: RuleContext): RuleResult {
  const { opportunity, author } = ctx;
  const evidence = resolveEvidence(opportunity, 'languages');
  const inputValues = {
    opportunityLanguages: opportunity.languages,
    authorLanguage: author.language,
  };
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'language',
      'Language acceptance is not backed by fresh, non-conflicting evidence.',
      inputValues,
      evidence,
    );
  }
  const accepted = opportunity.languages.includes(author.language);
  return buildResult(
    'language',
    accepted ? 'pass' : 'fail',
    accepted
      ? `Opportunity accepts languages [${opportunity.languages.join(', ')}] and the work is "${author.language}".`
      : `Opportunity accepts languages [${opportunity.languages.join(', ')}] but the work is "${author.language}".`,
    inputValues,
    evidence,
    'rule',
  );
}

/** Rule 3: minimum word count. */
function ruleMinWordCount(ctx: RuleContext): RuleResult {
  const { opportunity, author } = ctx;
  const evidence = resolveEvidence(opportunity, 'wordCount');
  const inputValues = { opportunityMin: opportunity.wordCount, authorWordCount: author.wordCount };
  if (opportunity.wordCount.kind === 'unknown' || opportunity.wordCount.min === null) {
    return unknownResult(
      'min_word_count',
      'The opportunity states no minimum word count, so the minimum-word rule cannot be confirmed.',
      inputValues,
      evidence,
    );
  }
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'min_word_count',
      'The minimum word count is not backed by fresh, non-conflicting evidence.',
      inputValues,
      evidence,
    );
  }
  const min = opportunity.wordCount.min;
  const ok = author.wordCount >= min;
  return buildResult(
    'min_word_count',
    ok ? 'pass' : 'fail',
    ok
      ? `Work word count ${author.wordCount} meets the minimum of ${min}.`
      : `Work word count ${author.wordCount} is below the minimum of ${min}.`,
    inputValues,
    evidence,
    'rule',
  );
}

/** Rule 4: maximum word count. */
function ruleMaxWordCount(ctx: RuleContext): RuleResult {
  const { opportunity, author } = ctx;
  const evidence = resolveEvidence(opportunity, 'wordCount');
  const inputValues = { opportunityMax: opportunity.wordCount, authorWordCount: author.wordCount };
  if (opportunity.wordCount.kind === 'unknown' || opportunity.wordCount.max === null) {
    return unknownResult(
      'max_word_count',
      'The opportunity states no maximum word count, so the maximum-word rule cannot be confirmed.',
      inputValues,
      evidence,
    );
  }
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'max_word_count',
      'The maximum word count is not backed by fresh, non-conflicting evidence.',
      inputValues,
      evidence,
    );
  }
  const max = opportunity.wordCount.max;
  const ok = author.wordCount <= max;
  return buildResult(
    'max_word_count',
    ok ? 'pass' : 'fail',
    ok
      ? `Work word count ${author.wordCount} does not exceed the maximum of ${max}.`
      : `Work word count ${author.wordCount} exceeds the maximum of ${max}.`,
    inputValues,
    evidence,
    'rule',
  );
}

/** Rule 5: submission window is open. */
function ruleSubmissionWindow(ctx: RuleContext): RuleResult {
  const { opportunity, now } = ctx;
  const evidence = resolveEvidence(opportunity, 'deadline');
  const inputValues = { status: opportunity.status, deadline: opportunity.deadline, now };

  // A known deadline that has already passed closes the window regardless of status.
  if (opportunity.deadline.kind === 'known') {
    const deadlineMs = Date.parse(opportunity.deadline.at);
    const nowMs = Date.parse(now);
    if (Number.isFinite(deadlineMs) && Number.isFinite(nowMs) && nowMs > deadlineMs) {
      if (!hasFreshEvidence(evidence)) {
        return unknownResult(
          'submission_window',
          'The deadline has passed but the evidence is not fresh enough to confirm the window state.',
          inputValues,
          evidence,
        );
      }
      return buildResult(
        'submission_window',
        'fail',
        `The submission deadline ${opportunity.deadline.at} has already passed.`,
        inputValues,
        evidence,
        'rule',
      );
    }
  }

  if (opportunity.status === 'open') {
    if (!hasFreshEvidence(evidence)) {
      return unknownResult(
        'submission_window',
        'The status is open but the backing evidence is not fresh.',
        inputValues,
        evidence,
      );
    }
    return buildResult(
      'submission_window',
      'pass',
      'The opportunity status is open and the window has not closed.',
      inputValues,
      evidence,
      'rule',
    );
  }
  if (opportunity.status === 'closed' || opportunity.status === 'paused') {
    if (!hasFreshEvidence(evidence)) {
      return unknownResult(
        'submission_window',
        'The status is not open but the backing evidence is not fresh.',
        inputValues,
        evidence,
      );
    }
    return buildResult(
      'submission_window',
      'fail',
      `The opportunity status is "${opportunity.status}", so the window is not open.`,
      inputValues,
      evidence,
      'rule',
    );
  }
  return unknownResult(
    'submission_window',
    'The submission window state is unknown.',
    inputValues,
    evidence,
  );
}

/** Rule 6: fee within the author's budget. */
function ruleFee(ctx: RuleContext): RuleResult {
  const { opportunity, author } = ctx;
  const evidence = resolveEvidence(opportunity, 'fee');
  const inputValues = { opportunityFee: opportunity.fee, authorMaxFee: author.maxFee };
  if (opportunity.fee.kind === 'unknown') {
    return unknownResult(
      'fee_budget',
      'The submission fee is unknown, so it cannot be checked against the budget.',
      inputValues,
      evidence,
    );
  }
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'fee_budget',
      'The submission fee is not backed by fresh, non-conflicting evidence.',
      inputValues,
      evidence,
    );
  }
  const ok = opportunity.fee.amount <= author.maxFee;
  return buildResult(
    'fee_budget',
    ok ? 'pass' : 'fail',
    ok
      ? `Submission fee ${opportunity.fee.amount} ${opportunity.fee.currency} is within the author's budget of ${author.maxFee}.`
      : `Submission fee ${opportunity.fee.amount} ${opportunity.fee.currency} exceeds the author's budget of ${author.maxFee}.`,
    inputValues,
    evidence,
    'rule',
  );
}

/** Rule 7: previously-published acceptance. */
function rulePreviouslyPublished(ctx: RuleContext): RuleResult {
  const { opportunity, author } = ctx;
  const evidence = resolveEvidence(opportunity, 'previouslyPublished');
  const inputValues = {
    opportunityPreviouslyPublished: opportunity.previouslyPublished,
    authorPreviouslyPublished: author.previouslyPublished,
  };
  // If the author has not previously published, the opportunity's policy is
  // irrelevant: there is no conflict.
  if (!author.previouslyPublished) {
    if (!hasFreshEvidence(evidence)) {
      return unknownResult(
        'previously_published',
        "The work is unpublished, but the opportunity's policy is not backed by fresh evidence.",
        inputValues,
        evidence,
      );
    }
    return buildResult(
      'previously_published',
      'pass',
      "The work has not been previously published, so the opportunity's policy does not conflict.",
      inputValues,
      evidence,
      'rule',
    );
  }
  if (opportunity.previouslyPublished.kind === 'unknown') {
    return unknownResult(
      'previously_published',
      'The opportunity does not state whether previously-published work is accepted.',
      inputValues,
      evidence,
    );
  }
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'previously_published',
      'The previously-published policy is not backed by fresh, non-conflicting evidence.',
      inputValues,
      evidence,
    );
  }
  const ok = opportunity.previouslyPublished.value;
  return buildResult(
    'previously_published',
    ok ? 'pass' : 'fail',
    ok
      ? 'The opportunity accepts previously-published work.'
      : 'The opportunity does not accept previously-published work.',
    inputValues,
    evidence,
    'rule',
  );
}

/** Rule 8: simultaneous-submission policy. */
function ruleSimultaneous(ctx: RuleContext): RuleResult {
  const { opportunity, author } = ctx;
  const evidence = resolveEvidence(opportunity, 'simultaneousSubmissions');
  const inputValues = {
    opportunityPolicy: opportunity.simultaneousSubmissions,
    authorAllowsSimultaneous: author.allowsSimultaneousSubmission,
  };
  // If the author will not submit simultaneously, the opportunity's policy
  // cannot cause a conflict.
  if (!author.allowsSimultaneousSubmission) {
    if (!hasFreshEvidence(evidence)) {
      return unknownResult(
        'simultaneous_submission',
        'The author will not submit simultaneously, but the policy evidence is not fresh.',
        inputValues,
        evidence,
      );
    }
    return buildResult(
      'simultaneous_submission',
      'pass',
      "The author will not submit simultaneously, so the opportunity's policy does not conflict.",
      inputValues,
      evidence,
      'rule',
    );
  }
  if (opportunity.simultaneousSubmissions === 'unknown') {
    return unknownResult(
      'simultaneous_submission',
      'The opportunity does not state its simultaneous-submission policy.',
      inputValues,
      evidence,
    );
  }
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'simultaneous_submission',
      'The simultaneous-submission policy is not backed by fresh, non-conflicting evidence.',
      inputValues,
      evidence,
    );
  }
  if (opportunity.simultaneousSubmissions === 'allowed') {
    return buildResult(
      'simultaneous_submission',
      'pass',
      'The opportunity allows simultaneous submissions.',
      inputValues,
      evidence,
      'rule',
    );
  }
  if (opportunity.simultaneousSubmissions === 'disallowed') {
    return buildResult(
      'simultaneous_submission',
      'fail',
      'The opportunity disallows simultaneous submissions.',
      inputValues,
      evidence,
      'rule',
    );
  }
  // 'conditional': the conditions are not stated, so compliance cannot be confirmed.
  return unknownResult(
    'simultaneous_submission',
    'The opportunity allows simultaneous submissions only under unstated conditions; compliance cannot be confirmed.',
    inputValues,
    evidence,
  );
}

/** Rule 9: AI-use policy (only when the work involves AI use). */
function ruleAiPolicy(ctx: RuleContext): RuleResult | undefined {
  const { opportunity, author } = ctx;
  if (!author.aiPolicyConcerned) {
    return undefined;
  }
  const evidence = resolveEvidence(opportunity, 'aiPolicy');
  const inputValues = { opportunityAiPolicy: opportunity.aiPolicy };
  if (opportunity.aiPolicy.status === 'unknown') {
    return unknownResult(
      'ai_policy',
      'The opportunity does not state an AI-use policy.',
      inputValues,
      evidence,
    );
  }
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'ai_policy',
      'The AI-use policy is not backed by fresh, non-conflicting evidence.',
      inputValues,
      evidence,
    );
  }
  if (opportunity.aiPolicy.status === 'allowed') {
    return buildResult(
      'ai_policy',
      'pass',
      'The opportunity allows AI use.',
      inputValues,
      evidence,
      'rule',
    );
  }
  if (opportunity.aiPolicy.status === 'disallowed') {
    return buildResult(
      'ai_policy',
      'fail',
      'The opportunity disallows AI use.',
      inputValues,
      evidence,
      'rule',
    );
  }
  // 'conditional': the conditions are not stated.
  return unknownResult(
    'ai_policy',
    'The opportunity allows AI use only under unstated conditions; compliance cannot be confirmed.',
    inputValues,
    evidence,
  );
}

/** Rule 10: rights/exclusivity conflict (only when the author has a constraint). */
function ruleRights(ctx: RuleContext): RuleResult | undefined {
  const { opportunity, author } = ctx;
  if (author.rightsExclusive !== true) {
    return undefined;
  }
  const evidence = resolveEvidence(opportunity, 'rightsSummary');
  const inputValues = {
    authorRightsExclusive: author.rightsExclusive,
    opportunityRightsSummary: opportunity.rightsSummary,
  };
  // The opportunity exposes only a rights summary, not structured rights terms,
  // so an exclusivity conflict cannot be confirmed programmatically. This is an
  // honest unknown rather than an assumption that there is no conflict.
  if (!hasFreshEvidence(evidence)) {
    return unknownResult(
      'rights_conflict',
      "The author requires exclusive rights, but the opportunity's rights terms are not backed by fresh evidence.",
      inputValues,
      evidence,
    );
  }
  return unknownResult(
    'rights_conflict',
    'The author requires exclusive rights, but the opportunity publishes only an unstructured rights summary; a conflict cannot be confirmed without structured rights terms.',
    inputValues,
    evidence,
  );
}

/** Evaluate every applicable rule and aggregate the overall result. */
export function evaluateEligibility(
  input: EligibilityInput,
  options: EligibilityOptions,
): EligibilityReport {
  const ctx: RuleContext = {
    opportunity: input.opportunity,
    author: input.author,
    now: options.now,
  };

  const rules: RuleResult[] = [];
  for (const rule of [
    ruleGenre,
    ruleLanguage,
    ruleMinWordCount,
    ruleMaxWordCount,
    ruleSubmissionWindow,
    ruleFee,
    rulePreviouslyPublished,
    ruleSimultaneous,
    ruleAiPolicy,
    ruleRights,
  ]) {
    const result = rule(ctx);
    if (result !== undefined) {
      rules.push(result);
    }
  }

  // Aggregation strategy:
  // - Any explicit fail => not_eligible (a hard rule violation).
  // - Otherwise, any applicable unknown => needs_review (cannot confirm full
  //   eligibility without a human check).
  // - All applicable rules pass => eligible.
  const hasFail = rules.some((r) => r.status === 'fail');
  const hasUnknown = rules.some((r) => r.status === 'unknown');
  const overall: OverallResult = hasFail
    ? 'not_eligible'
    : hasUnknown
      ? 'needs_review'
      : 'eligible';
  const summary =
    overall === 'eligible'
      ? 'All applicable rules pass with fresh evidence; the work is eligible.'
      : overall === 'not_eligible'
        ? 'At least one applicable rule fails; the work is not eligible.'
        : 'No rule fails, but at least one applicable rule is unknown; human review is required.';

  return { overall, rules, summary };
}
