/**
 * Evidence-grounded side-by-side opportunity comparator.
 *
 * Compares 2 to 4 opportunities from the same provenance class (strictly
 * refusing mixed real + synthetic records) across all concrete publisher-stated
 * fields, surfacing differences, verification warnings (`needs_review`, `stale`,
 * `disputed`), normalized rights coverage, and optional live eligibility
 * verdicts without inventing any missing facts.
 */

import type { Opportunity } from '../domain/opportunity';
import type { AuthorWorkAttributes, EligibilityReport } from '../eligibility/engine';
import { evaluateEligibility } from '../eligibility/engine';
import type { BatchCheckableEntry } from '../batch/batchEvaluator';

export const MIN_COMPARE_ITEMS = 2;
export const MAX_COMPARE_ITEMS = 4;

export type ComparisonFieldId =
  | 'verificationStatus'
  | 'status'
  | 'deadline'
  | 'wordCount'
  | 'fee'
  | 'simultaneousSubmissions'
  | 'previouslyPublished'
  | 'aiPolicy'
  | 'rights'
  | 'genres'
  | 'languages'
  | 'eligibility';

export interface ComparisonCell {
  readonly opportunityId: string;
  readonly displayValue: string;
  readonly normalizedKey: string;
  readonly isUnknownOrUncertain: boolean;
  readonly warning: string | null;
  readonly sourceUrl: string | null;
  readonly excerpt: string | null;
}

export interface ComparisonRow {
  readonly fieldId: ComparisonFieldId;
  readonly label: string;
  readonly hasDifferences: boolean;
  readonly cells: readonly ComparisonCell[];
}

export interface ComparisonColumnSummary {
  readonly opportunityId: string;
  readonly publisher: string;
  readonly title: string;
  readonly officialSubmissionUrl: string;
  readonly verificationStatus: Opportunity['verificationStatus'];
  readonly warnings: readonly string[];
  readonly eligibilityReport: EligibilityReport | null;
}

export interface ComparisonMatrix {
  readonly catalogKind: 'real_publisher' | 'synthetic_demo';
  readonly asOf: string;
  readonly columns: readonly ComparisonColumnSummary[];
  readonly rows: readonly ComparisonRow[];
  readonly differingRowCount: number;
  readonly sharedRowCount: number;
}

export interface ComparisonError {
  readonly path: string;
  readonly message: string;
}

export type ComparisonResult =
  | { readonly ok: true; readonly value: ComparisonMatrix }
  | { readonly ok: false; readonly errors: readonly ComparisonError[] };

export interface CompareOpportunitiesInput {
  readonly entries: readonly BatchCheckableEntry[];
  readonly asOf: string;
  readonly maxEvidenceAgeDays: number;
  readonly author?: AuthorWorkAttributes;
}

function isSyntheticKind(kind: BatchCheckableEntry['sourceKind']): boolean {
  return kind === 'publisher_node_demo' || kind === 'catalog_demo';
}

function findPrimaryEvidence(
  entry: BatchCheckableEntry,
  claimField: string,
): { readonly sourceUrl: string | null; readonly excerpt: string | null } {
  const normalizedField = claimField === 'rightsSummary' ? 'rights' : claimField;
  const fromEligibility = entry.eligibilityEvidence.find((ev) => ev.field === normalizedField);
  if (fromEligibility !== undefined) {
    return { sourceUrl: fromEligibility.sourceUrl, excerpt: fromEligibility.excerpt };
  }
  const fromOpp = entry.opportunity.evidence.find((ev) => ev.claimFields.includes(claimField));
  if (fromOpp !== undefined) {
    return { sourceUrl: fromOpp.sourceUrl, excerpt: fromOpp.excerpt ?? null };
  }
  return { sourceUrl: null, excerpt: null };
}

function formatWordCountCell(opp: Opportunity): {
  readonly display: string;
  readonly key: string;
  readonly uncertain: boolean;
} {
  if (opp.wordCount.kind === 'unknown') {
    return { display: 'Unknown', key: 'unknown', uncertain: true };
  }
  const { min, max } = opp.wordCount;
  if (min !== null && max !== null) {
    return {
      display: `${min.toLocaleString('en-US')}–${max.toLocaleString('en-US')} words`,
      key: `${min}-${max}`,
      uncertain: opp.verificationStatus === 'disputed' || opp.verificationStatus === 'needs_review',
    };
  }
  if (max !== null) {
    return {
      display: `Up to ${max.toLocaleString('en-US')} words`,
      key: `max-${max}`,
      uncertain: opp.verificationStatus === 'disputed' || opp.verificationStatus === 'needs_review',
    };
  }
  if (min !== null) {
    return {
      display: `At least ${min.toLocaleString('en-US')} words`,
      key: `min-${min}`,
      uncertain: opp.verificationStatus === 'disputed' || opp.verificationStatus === 'needs_review',
    };
  }
  return { display: 'Unknown', key: 'unknown', uncertain: true };
}

function formatFeeCell(opp: Opportunity): {
  readonly display: string;
  readonly key: string;
  readonly uncertain: boolean;
} {
  if (opp.fee.kind === 'unknown') {
    return { display: 'Unknown (never assumed free)', key: 'unknown', uncertain: true };
  }
  if (opp.fee.amount === 0) {
    return {
      display: `Free (${opp.fee.currency} 0.00)`,
      key: `0-${opp.fee.currency}`,
      uncertain: false,
    };
  }
  return {
    display: `${opp.fee.currency} ${opp.fee.amount.toFixed(2)}`,
    key: `${opp.fee.amount.toFixed(2)}-${opp.fee.currency}`,
    uncertain: false,
  };
}

function formatDeadlineCell(opp: Opportunity): {
  readonly display: string;
  readonly key: string;
  readonly uncertain: boolean;
} {
  if (opp.deadline.kind === 'unknown') {
    return { display: 'Unknown / cap-based', key: 'unknown', uncertain: true };
  }
  return {
    display: `${opp.deadline.at} (${opp.deadline.timezone})`,
    key: `${opp.deadline.at}|${opp.deadline.timezone}`,
    uncertain: false,
  };
}

function formatPreviouslyPublishedCell(opp: Opportunity): {
  readonly display: string;
  readonly key: string;
  readonly uncertain: boolean;
} {
  if (opp.previouslyPublished.kind === 'unknown') {
    return { display: 'Unknown', key: 'unknown', uncertain: true };
  }
  return opp.previouslyPublished.value
    ? { display: 'Reprints accepted', key: 'accepted', uncertain: false }
    : { display: 'Unpublished only', key: 'unpublished-only', uncertain: false };
}

function formatRightsCell(entry: BatchCheckableEntry): {
  readonly display: string;
  readonly key: string;
  readonly uncertain: boolean;
  readonly warning: string | null;
} {
  const rightsEv = entry.eligibilityEvidence.find((ev) => ev.field === 'rights');
  if (
    rightsEv !== undefined &&
    rightsEv.verificationStatus === 'verified' &&
    typeof rightsEv.value === 'object' &&
    rightsEv.value !== null &&
    Array.isArray((rightsEv.value as { unavailableRights?: unknown }).unavailableRights)
  ) {
    const unavailable = (rightsEv.value as { unavailableRights: readonly string[] })
      .unavailableRights;
    return {
      display: `${entry.opportunity.rightsSummary} [Normalized: ${unavailable.join(', ')}]`,
      key: [...unavailable].sort().join(','),
      uncertain: false,
      warning: null,
    };
  }

  const warning =
    entry.opportunity.verificationStatus === 'needs_review'
      ? 'Record is needs_review; rights check fails closed to unknown.'
      : entry.opportunity.verificationStatus === 'stale'
        ? 'Record is stale; rights check fails closed to unknown.'
        : 'Rights terms not structured from verbatim excerpt; eligibility evaluates as unknown.';

  return {
    display: entry.opportunity.rightsSummary,
    key: `unstructured:${entry.opportunity.id}`,
    uncertain: true,
    warning,
  };
}

function buildColumnWarnings(entry: BatchCheckableEntry): string[] {
  const warnings: string[] = [];
  const { opportunity } = entry;
  if (opportunity.verificationStatus === 'needs_review') {
    warnings.push(
      'Verification status is needs_review: deterministic rules fail closed to unknown.',
    );
  } else if (opportunity.verificationStatus === 'stale') {
    warnings.push('Verification status is stale: guidelines require re-verification.');
  } else if (opportunity.verificationStatus === 'disputed') {
    warnings.push('Verification status is disputed: conflicting official statements preserved.');
  }
  if (opportunity.fee.kind === 'unknown') {
    warnings.push('Submission fee is unknown (never assumed free).');
  }
  if (opportunity.deadline.kind === 'unknown') {
    warnings.push('Closing deadline is unknown or cap-based.');
  }
  if (opportunity.aiPolicy.status === 'unknown') {
    warnings.push('AI policy is not stated in stored official excerpts.');
  }
  return warnings;
}

function buildRow(
  fieldId: ComparisonFieldId,
  label: string,
  cells: readonly ComparisonCell[],
): ComparisonRow {
  const distinctKeys = new Set(cells.map((cell) => cell.normalizedKey));
  return {
    fieldId,
    label,
    hasDifferences: distinctKeys.size > 1,
    cells,
  };
}

/**
 * Build a deterministic side-by-side comparison matrix for 2–4 opportunities.
 */
export function compareOpportunities(input: CompareOpportunitiesInput): ComparisonResult {
  const errors: ComparisonError[] = [];

  if (input.entries.length < MIN_COMPARE_ITEMS) {
    errors.push({
      path: 'entries',
      message: `Select at least ${MIN_COMPARE_ITEMS} opportunities to compare.`,
    });
  }
  if (input.entries.length > MAX_COMPARE_ITEMS) {
    errors.push({
      path: 'entries',
      message: `Cannot compare more than ${MAX_COMPARE_ITEMS} opportunities at once.`,
    });
  }

  const hasReal = input.entries.some((entry) => entry.sourceKind === 'real_publisher');
  const hasSynthetic = input.entries.some((entry) => isSyntheticKind(entry.sourceKind));
  if (hasReal && hasSynthetic) {
    errors.push({
      path: 'entries',
      message: 'Cannot compare real publisher opportunities alongside synthetic demo fixtures.',
    });
  }

  const seenIds = new Set<string>();
  input.entries.forEach((entry, index) => {
    if (seenIds.has(entry.opportunity.id)) {
      errors.push({
        path: `entries[${index}].opportunity.id`,
        message: `Duplicate opportunity id in comparison: ${entry.opportunity.id}.`,
      });
    }
    seenIds.add(entry.opportunity.id);
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const reports = new Map<string, EligibilityReport>();
  if (input.author !== undefined) {
    for (let i = 0; i < input.entries.length; i += 1) {
      const entry = input.entries[i];
      if (entry === undefined) continue;
      const evaluated = evaluateEligibility({
        opportunity: entry.opportunity,
        author: input.author,
        evidence: entry.eligibilityEvidence,
        asOf: input.asOf,
        maxEvidenceAgeDays: input.maxEvidenceAgeDays,
      });
      if (!evaluated.ok) {
        for (const err of evaluated.errors) {
          errors.push({ path: `entries[${i}].${err.path}`, message: err.message });
        }
      } else {
        reports.set(entry.opportunity.id, evaluated.value);
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const columns: ComparisonColumnSummary[] = input.entries.map((entry) => ({
    opportunityId: entry.opportunity.id,
    publisher: entry.opportunity.publisher,
    title: entry.opportunity.title,
    officialSubmissionUrl: entry.opportunity.officialSubmissionUrl,
    verificationStatus: entry.opportunity.verificationStatus,
    warnings: buildColumnWarnings(entry),
    eligibilityReport: reports.get(entry.opportunity.id) ?? null,
  }));

  const rows: ComparisonRow[] = [];

  if (input.author !== undefined) {
    rows.push(
      buildRow(
        'eligibility',
        'Eligibility Verdict',
        input.entries.map((entry) => {
          const report = reports.get(entry.opportunity.id);
          if (report === undefined) {
            return {
              opportunityId: entry.opportunity.id,
              displayValue: 'Not evaluated',
              normalizedKey: 'none',
              isUnknownOrUncertain: true,
              warning: null,
              sourceUrl: null,
              excerpt: null,
            };
          }
          const pass = report.rules.filter((r) => r.status === 'pass').length;
          const fail = report.rules.filter((r) => r.status === 'fail').length;
          const unknown = report.rules.filter((r) => r.status === 'unknown').length;
          return {
            opportunityId: entry.opportunity.id,
            displayValue: `${report.decision} (${pass} pass · ${fail} fail · ${unknown} unknown)`,
            normalizedKey: report.decision,
            isUnknownOrUncertain: report.decision === 'needs-manual-verification',
            warning:
              report.decision === 'needs-manual-verification'
                ? 'One or more rules require manual verification.'
                : null,
            sourceUrl: entry.opportunity.officialSubmissionUrl,
            excerpt: null,
          };
        }),
      ),
    );
  }

  rows.push(
    buildRow(
      'verificationStatus',
      'Verification Status',
      input.entries.map((entry) => ({
        opportunityId: entry.opportunity.id,
        displayValue: entry.opportunity.verificationStatus,
        normalizedKey: entry.opportunity.verificationStatus,
        isUnknownOrUncertain: entry.opportunity.verificationStatus !== 'verified',
        warning:
          entry.opportunity.verificationStatus !== 'verified'
            ? `Status is ${entry.opportunity.verificationStatus}; unverified rules fail closed.`
            : null,
        sourceUrl: entry.opportunity.officialSubmissionUrl,
        excerpt: null,
      })),
    ),
    buildRow(
      'status',
      'Submission Status',
      input.entries.map((entry) => {
        const ev = findPrimaryEvidence(entry, 'status');
        return {
          opportunityId: entry.opportunity.id,
          displayValue: entry.opportunity.status,
          normalizedKey: entry.opportunity.status,
          isUnknownOrUncertain: entry.opportunity.status === 'unknown',
          warning:
            entry.opportunity.status === 'unknown' ? 'Live submission status is unknown.' : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'deadline',
      'Closing Deadline',
      input.entries.map((entry) => {
        const formatted = formatDeadlineCell(entry.opportunity);
        const ev = findPrimaryEvidence(entry, 'deadline');
        return {
          opportunityId: entry.opportunity.id,
          displayValue: formatted.display,
          normalizedKey: formatted.key,
          isUnknownOrUncertain: formatted.uncertain,
          warning: formatted.uncertain ? 'No verified fixed closing instant.' : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'wordCount',
      'Word Count Limits',
      input.entries.map((entry) => {
        const formatted = formatWordCountCell(entry.opportunity);
        const ev = findPrimaryEvidence(entry, 'wordCount');
        const disputed = entry.eligibilityEvidence.some(
          (item) => item.field === 'wordCount' && item.verificationStatus === 'disputed',
        );
        return {
          opportunityId: entry.opportunity.id,
          displayValue: disputed ? `${formatted.display} (disputed)` : formatted.display,
          normalizedKey: disputed ? `disputed:${formatted.key}` : formatted.key,
          isUnknownOrUncertain: formatted.uncertain || disputed,
          warning: disputed ? 'Conflicting official word limits preserved as disputed.' : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'fee',
      'Submission Fee',
      input.entries.map((entry) => {
        const formatted = formatFeeCell(entry.opportunity);
        const ev = findPrimaryEvidence(entry, 'fee');
        return {
          opportunityId: entry.opportunity.id,
          displayValue: formatted.display,
          normalizedKey: formatted.key,
          isUnknownOrUncertain: formatted.uncertain,
          warning: formatted.uncertain ? 'Fee not stated in stored excerpt.' : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'simultaneousSubmissions',
      'Simultaneous Submissions',
      input.entries.map((entry) => {
        const ev = findPrimaryEvidence(entry, 'simultaneousSubmissions');
        const policy = entry.opportunity.simultaneousSubmissions;
        return {
          opportunityId: entry.opportunity.id,
          displayValue: policy,
          normalizedKey: policy,
          isUnknownOrUncertain: policy === 'unknown' || policy === 'conditional',
          warning:
            policy === 'unknown' || policy === 'conditional'
              ? 'Check publisher guidelines before submitting simultaneously.'
              : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'previouslyPublished',
      'Previously Published / Reprints',
      input.entries.map((entry) => {
        const formatted = formatPreviouslyPublishedCell(entry.opportunity);
        const ev = findPrimaryEvidence(entry, 'previouslyPublished');
        return {
          opportunityId: entry.opportunity.id,
          displayValue: formatted.display,
          normalizedKey: formatted.key,
          isUnknownOrUncertain: formatted.uncertain,
          warning: formatted.uncertain ? 'Reprint policy not stated in stored excerpt.' : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'aiPolicy',
      'AI-Use Policy',
      input.entries.map((entry) => {
        const ev = findPrimaryEvidence(entry, 'aiPolicy');
        const { status, summary } = entry.opportunity.aiPolicy;
        return {
          opportunityId: entry.opportunity.id,
          displayValue: summary !== undefined ? `${status}: ${summary}` : status,
          normalizedKey: status,
          isUnknownOrUncertain: status === 'unknown' || status === 'conditional',
          warning: status === 'unknown' ? 'AI policy not stated on inspected page.' : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'rights',
      'Rights & Exclusivity',
      input.entries.map((entry) => {
        const formatted = formatRightsCell(entry);
        const ev = findPrimaryEvidence(entry, 'rightsSummary');
        return {
          opportunityId: entry.opportunity.id,
          displayValue: formatted.display,
          normalizedKey: formatted.key,
          isUnknownOrUncertain: formatted.uncertain,
          warning: formatted.warning,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'genres',
      'Genres',
      input.entries.map((entry) => {
        const ev = findPrimaryEvidence(entry, 'genres');
        const sorted = [...entry.opportunity.genres].sort();
        return {
          opportunityId: entry.opportunity.id,
          displayValue: entry.opportunity.genres.join(', '),
          normalizedKey: sorted.join(','),
          isUnknownOrUncertain: ev.excerpt === null,
          warning:
            ev.excerpt === null
              ? 'Genre list not backed by a direct genre excerpt in eligibility evidence.'
              : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
    buildRow(
      'languages',
      'Languages',
      input.entries.map((entry) => {
        const ev = findPrimaryEvidence(entry, 'languages');
        const sorted = [...entry.opportunity.languages].sort();
        return {
          opportunityId: entry.opportunity.id,
          displayValue: entry.opportunity.languages.join(', '),
          normalizedKey: sorted.join(','),
          isUnknownOrUncertain: ev.excerpt === null,
          warning:
            ev.excerpt === null
              ? 'Language requirement not quoted in stored excerpt (evaluates as unknown).'
              : null,
          sourceUrl: ev.sourceUrl,
          excerpt: ev.excerpt,
        };
      }),
    ),
  );

  const differingRowCount = rows.filter((row) => row.hasDifferences).length;
  const sharedRowCount = rows.length - differingRowCount;

  return {
    ok: true,
    value: {
      catalogKind: hasReal ? 'real_publisher' : 'synthetic_demo',
      asOf: input.asOf,
      columns,
      rows,
      differingRowCount,
      sharedRowCount,
    },
  };
}
