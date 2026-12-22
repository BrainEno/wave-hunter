/**
 * Deterministic multi-opportunity batch eligibility screener.
 *
 * Evaluates a single writer's work metadata against an entire homogeneous
 * catalog of real publisher opportunities OR synthetic demo fixtures (strictly
 * refusing mixed sources). Every rule status, explanation, and evidence trace
 * comes directly from `evaluateEligibility()` — never from heuristics or LLM
 * inference.
 */

import type { Opportunity, OpportunityStatus, VerificationStatus } from '../domain/opportunity';
import type {
  AuthorWorkAttributes,
  EligibilityDecision,
  EligibilityEvidence,
  EligibilityReport,
  EligibilityRuleResult,
} from '../eligibility/engine';
import { evaluateEligibility } from '../eligibility/engine';
import type { SchedulerEvidence } from '../scheduler/scheduler';

export type BatchSourceKind = 'real_publisher' | 'publisher_node_demo' | 'catalog_demo';

export interface BatchCheckableEntry {
  readonly opportunity: Opportunity;
  readonly eligibilityEvidence: readonly EligibilityEvidence[];
  readonly schedulerEvidence?: readonly SchedulerEvidence[];
  readonly sourceKind: BatchSourceKind;
}

export type BatchDecisionFilter = 'all' | EligibilityDecision;

export interface BatchFilterOptions {
  readonly decision?: BatchDecisionFilter;
  readonly zeroFeeOnly?: boolean;
  readonly verifiedOnly?: boolean;
  readonly status?: 'all' | OpportunityStatus;
  readonly search?: string;
}

export interface BatchEvaluationInput {
  readonly author: AuthorWorkAttributes;
  readonly entries: readonly BatchCheckableEntry[];
  readonly asOf: string;
  readonly maxEvidenceAgeDays: number;
  readonly filters?: BatchFilterOptions;
}

export interface BatchEvaluatedItem {
  readonly opportunity: Opportunity;
  readonly sourceKind: BatchSourceKind;
  readonly report: EligibilityReport;
  readonly passCount: number;
  readonly failCount: number;
  readonly unknownCount: number;
  readonly hasNonVerifiedStatus: boolean;
  readonly effectiveFeeAmount: number | null;
}

export interface BatchRuleHistogramEntry {
  readonly ruleId: string;
  readonly passCount: number;
  readonly failCount: number;
  readonly unknownCount: number;
}

export interface BatchEvaluationSummary {
  readonly totalEntries: number;
  readonly filteredEntries: number;
  readonly eligibleCount: number;
  readonly needsManualVerificationCount: number;
  readonly ineligibleCount: number;
  readonly zeroFeeCount: number;
  readonly verifiedCount: number;
  readonly needsReviewCount: number;
  readonly staleCount: number;
  readonly disputedCount: number;
}

export interface BatchEvaluationResult {
  readonly catalogKind: 'real_publisher' | 'synthetic_demo';
  readonly asOf: string;
  readonly maxEvidenceAgeDays: number;
  readonly author: AuthorWorkAttributes;
  readonly summary: BatchEvaluationSummary;
  readonly ruleHistogram: readonly BatchRuleHistogramEntry[];
  readonly items: readonly BatchEvaluatedItem[];
}

export interface BatchError {
  readonly path: string;
  readonly message: string;
}

export type BatchResult =
  | { readonly ok: true; readonly value: BatchEvaluationResult }
  | { readonly ok: false; readonly errors: readonly BatchError[] };

function isSyntheticSource(kind: BatchSourceKind): boolean {
  return kind === 'publisher_node_demo' || kind === 'catalog_demo';
}

function decisionRank(decision: EligibilityDecision): number {
  switch (decision) {
    case 'eligible':
      return 0;
    case 'needs-manual-verification':
      return 1;
    case 'ineligible':
      return 2;
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function verificationRank(status: VerificationStatus): number {
  switch (status) {
    case 'verified':
      return 0;
    case 'disputed':
      return 1;
    case 'needs_review':
      return 2;
    case 'stale':
      return 3;
    default: {
      const exhaustive: never = status;
      return exhaustive;
    }
  }
}

function compareEvaluatedItems(a: BatchEvaluatedItem, b: BatchEvaluatedItem): number {
  const rankDiff = decisionRank(a.report.decision) - decisionRank(b.report.decision);
  if (rankDiff !== 0) return rankDiff;

  if (a.failCount !== b.failCount) return a.failCount - b.failCount;
  if (a.unknownCount !== b.unknownCount) return a.unknownCount - b.unknownCount;

  const verDiff =
    verificationRank(a.opportunity.verificationStatus) -
    verificationRank(b.opportunity.verificationStatus);
  if (verDiff !== 0) return verDiff;

  const feeA = a.effectiveFeeAmount ?? Number.POSITIVE_INFINITY;
  const feeB = b.effectiveFeeAmount ?? Number.POSITIVE_INFINITY;
  if (feeA !== feeB) return feeA - feeB;

  return a.opportunity.id.localeCompare(b.opportunity.id);
}

function matchesFilters(
  item: BatchEvaluatedItem,
  filters: BatchFilterOptions | undefined,
): boolean {
  if (filters === undefined) return true;

  if (
    filters.decision !== undefined &&
    filters.decision !== 'all' &&
    item.report.decision !== filters.decision
  ) {
    return false;
  }

  if (filters.zeroFeeOnly === true) {
    if (item.opportunity.fee.kind !== 'known' || item.opportunity.fee.amount !== 0) {
      return false;
    }
  }

  if (filters.verifiedOnly === true && item.opportunity.verificationStatus !== 'verified') {
    return false;
  }

  if (
    filters.status !== undefined &&
    filters.status !== 'all' &&
    item.opportunity.status !== filters.status
  ) {
    return false;
  }

  if (filters.search !== undefined && filters.search.trim() !== '') {
    const needle = filters.search.trim().toLowerCase();
    const haystack = [
      item.opportunity.title,
      item.opportunity.publisher,
      item.opportunity.id,
      ...item.opportunity.genres,
    ]
      .join(' ')
      .toLowerCase();
    if (!haystack.includes(needle)) return false;
  }

  return true;
}

function buildRuleHistogram(items: readonly BatchEvaluatedItem[]): BatchRuleHistogramEntry[] {
  const counts = new Map<string, { pass: number; fail: number; unknown: number }>();

  for (const item of items) {
    for (const rule of item.report.rules) {
      const bucket = counts.get(rule.ruleId) ?? { pass: 0, fail: 0, unknown: 0 };
      if (rule.status === 'pass') bucket.pass += 1;
      else if (rule.status === 'fail') bucket.fail += 1;
      else bucket.unknown += 1;
      counts.set(rule.ruleId, bucket);
    }
  }

  return [...counts.entries()]
    .map(([ruleId, bucket]) => ({
      ruleId,
      passCount: bucket.pass,
      failCount: bucket.fail,
      unknownCount: bucket.unknown,
    }))
    .sort((a, b) => {
      if (b.failCount !== a.failCount) return b.failCount - a.failCount;
      if (b.unknownCount !== a.unknownCount) return b.unknownCount - a.unknownCount;
      return a.ruleId.localeCompare(b.ruleId);
    });
}

function summarizeRuleCounts(rules: readonly EligibilityRuleResult[]): {
  readonly passCount: number;
  readonly failCount: number;
  readonly unknownCount: number;
} {
  let passCount = 0;
  let failCount = 0;
  let unknownCount = 0;
  for (const rule of rules) {
    if (rule.status === 'pass') passCount += 1;
    else if (rule.status === 'fail') failCount += 1;
    else unknownCount += 1;
  }
  return { passCount, failCount, unknownCount };
}

/**
 * Evaluate a single author work against a homogeneous batch of opportunities.
 */
export function evaluateBatchEligibility(input: BatchEvaluationInput): BatchResult {
  const errors: BatchError[] = [];

  if (input.entries.length === 0) {
    return {
      ok: false,
      errors: [{ path: 'entries', message: 'At least one opportunity entry is required.' }],
    };
  }

  const hasReal = input.entries.some((entry) => entry.sourceKind === 'real_publisher');
  const hasSynthetic = input.entries.some((entry) => isSyntheticSource(entry.sourceKind));
  if (hasReal && hasSynthetic) {
    return {
      ok: false,
      errors: [
        {
          path: 'entries',
          message:
            'Real publisher records and synthetic demo fixtures cannot be mixed in the same batch evaluation.',
        },
      ],
    };
  }

  const seenIds = new Set<string>();
  const evaluatedAll: BatchEvaluatedItem[] = [];

  for (let index = 0; index < input.entries.length; index += 1) {
    const entry = input.entries[index];
    if (entry === undefined) continue;

    if (seenIds.has(entry.opportunity.id)) {
      errors.push({
        path: `entries[${index}].opportunity.id`,
        message: `Duplicate opportunity id in batch: ${entry.opportunity.id}.`,
      });
      continue;
    }
    seenIds.add(entry.opportunity.id);

    const reportResult = evaluateEligibility({
      opportunity: entry.opportunity,
      author: input.author,
      evidence: entry.eligibilityEvidence,
      asOf: input.asOf,
      maxEvidenceAgeDays: input.maxEvidenceAgeDays,
    });

    if (!reportResult.ok) {
      for (const err of reportResult.errors) {
        errors.push({
          path: `entries[${index}].${err.path}`,
          message: err.message,
        });
      }
      continue;
    }

    const counts = summarizeRuleCounts(reportResult.value.rules);
    evaluatedAll.push({
      opportunity: entry.opportunity,
      sourceKind: entry.sourceKind,
      report: reportResult.value,
      passCount: counts.passCount,
      failCount: counts.failCount,
      unknownCount: counts.unknownCount,
      hasNonVerifiedStatus: entry.opportunity.verificationStatus !== 'verified',
      effectiveFeeAmount:
        entry.opportunity.fee.kind === 'known' ? entry.opportunity.fee.amount : null,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  evaluatedAll.sort(compareEvaluatedItems);
  const filtered = evaluatedAll.filter((item) => matchesFilters(item, input.filters));

  let eligibleCount = 0;
  let needsManualVerificationCount = 0;
  let ineligibleCount = 0;
  let zeroFeeCount = 0;
  let verifiedCount = 0;
  let needsReviewCount = 0;
  let staleCount = 0;
  let disputedCount = 0;

  for (const item of evaluatedAll) {
    if (item.report.decision === 'eligible') eligibleCount += 1;
    else if (item.report.decision === 'needs-manual-verification')
      needsManualVerificationCount += 1;
    else ineligibleCount += 1;

    if (item.opportunity.fee.kind === 'known' && item.opportunity.fee.amount === 0) {
      zeroFeeCount += 1;
    }

    if (item.opportunity.verificationStatus === 'verified') verifiedCount += 1;
    else if (item.opportunity.verificationStatus === 'needs_review') needsReviewCount += 1;
    else if (item.opportunity.verificationStatus === 'stale') staleCount += 1;
    else if (item.opportunity.verificationStatus === 'disputed') disputedCount += 1;
  }

  return {
    ok: true,
    value: {
      catalogKind: hasReal ? 'real_publisher' : 'synthetic_demo',
      asOf: input.asOf,
      maxEvidenceAgeDays: input.maxEvidenceAgeDays,
      author: input.author,
      summary: {
        totalEntries: evaluatedAll.length,
        filteredEntries: filtered.length,
        eligibleCount,
        needsManualVerificationCount,
        ineligibleCount,
        zeroFeeCount,
        verifiedCount,
        needsReviewCount,
        staleCount,
        disputedCount,
      },
      ruleHistogram: buildRuleHistogram(filtered),
      items: filtered,
    },
  };
}
