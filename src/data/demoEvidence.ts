/**
 * Normalized synthetic evidence for interactive local demos of the
 * deterministic eligibility engine and submission scheduler.
 *
 * IMPORTANT:
 * - Every record here is fictional demo data backed by RFC 2606 `.invalid` URLs.
 * - Real publisher rules will never be placed in this file.
 * - Values are derived directly from the validated `demoCatalog.ts` records and
 *   the fictional publisher-node fixtures so facts never drift between views.
 */

import type { Opportunity } from '../domain/opportunity';
import type { EligibilityEvidence } from '../eligibility/engine';
import type { SchedulerEvidence } from '../scheduler/scheduler';
import { validatePeerGuidelinesArtifact } from '../agent/peerResult';
import { FICTIONAL_NODE_PRESETS } from '../publisherNode/fixtures';

export interface DemoCheckableEntry {
  readonly sourceKind: 'catalog_demo' | 'publisher_node_demo';
  readonly opportunity: Opportunity;
  readonly eligibilityEvidence: readonly EligibilityEvidence[];
  readonly schedulerEvidence: readonly SchedulerEvidence[];
  readonly responseTimeDays?: number;
}

const SYNTHETIC_RESPONSE_DAYS: Readonly<Record<string, number>> = {
  'lantern-grove-fiction-demo': 30,
  'briarwood-speculative-demo': 45,
};

function syntheticExcerpt(field: string, valueText: string): string {
  return `SYNTHETIC DEMO FIXTURE ONLY (${field}): ${valueText}`;
}

function evidenceStatusFor(opportunity: Opportunity): EligibilityEvidence['verificationStatus'] {
  if (opportunity.verificationStatus === 'stale') return 'stale';
  if (opportunity.verificationStatus === 'disputed') return 'disputed';
  return 'verified';
}

function schedulerStatusFor(opportunity: Opportunity): SchedulerEvidence['status'] {
  if (opportunity.verificationStatus === 'stale') return 'stale';
  if (opportunity.verificationStatus === 'disputed') return 'disputed';
  return 'verified';
}

/**
 * Derive normalized eligibility evidence from a synthetic catalog opportunity.
 * Preserves `unknown`, `stale`, and `disputed` statuses verbatim so the engine
 * produces honest `unknown` conclusions instead of fabricated certainty.
 */
export function buildSyntheticEligibilityEvidence(
  opportunity: Opportunity,
): readonly EligibilityEvidence[] {
  const firstSource = opportunity.evidence[0];
  if (firstSource === undefined) return [];
  const sourceUrl = firstSource.sourceUrl;
  const verifiedAt = firstSource.retrievedAt;
  const sourceType = firstSource.sourceType;
  const status = evidenceStatusFor(opportunity);

  const items: EligibilityEvidence[] = [
    {
      field: 'genres',
      value: opportunity.genres,
      sourceUrl,
      excerpt: syntheticExcerpt('genres', opportunity.genres.join(', ')),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
    {
      field: 'languages',
      value: opportunity.languages,
      sourceUrl,
      excerpt: syntheticExcerpt('languages', opportunity.languages.join(', ')),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
    {
      field: 'status',
      value: opportunity.status,
      sourceUrl,
      excerpt: syntheticExcerpt('status', opportunity.status),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
    {
      field: 'deadline',
      value: opportunity.deadline,
      sourceUrl,
      excerpt: syntheticExcerpt(
        'deadline',
        opportunity.deadline.kind === 'known'
          ? `${opportunity.deadline.at} (${opportunity.deadline.timezone})`
          : 'not stated',
      ),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
    {
      field: 'wordCount',
      value: opportunity.wordCount,
      sourceUrl,
      excerpt: syntheticExcerpt(
        'wordCount',
        opportunity.wordCount.kind === 'known'
          ? `min ${opportunity.wordCount.min ?? 'none'}, max ${opportunity.wordCount.max ?? 'none'}`
          : 'not stated',
      ),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
    {
      field: 'fee',
      value: opportunity.fee,
      sourceUrl,
      excerpt: syntheticExcerpt(
        'fee',
        opportunity.fee.kind === 'known'
          ? `${opportunity.fee.amount} ${opportunity.fee.currency}`
          : 'not stated',
      ),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
    {
      field: 'simultaneousSubmissions',
      value: opportunity.simultaneousSubmissions,
      sourceUrl,
      excerpt: syntheticExcerpt('simultaneousSubmissions', opportunity.simultaneousSubmissions),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
    {
      field: 'previouslyPublished',
      value: opportunity.previouslyPublished,
      sourceUrl,
      excerpt: syntheticExcerpt(
        'previouslyPublished',
        opportunity.previouslyPublished.kind === 'known'
          ? String(opportunity.previouslyPublished.value)
          : 'not stated',
      ),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
    {
      field: 'aiPolicy',
      value: opportunity.aiPolicy,
      sourceUrl,
      excerpt: syntheticExcerpt('aiPolicy', opportunity.aiPolicy.status),
      verifiedAt,
      sourceType,
      verificationStatus: status,
    },
  ];
  return items;
}

/** Derive normalized scheduler evidence from a synthetic opportunity. */
export function buildSyntheticSchedulerEvidence(
  opportunity: Opportunity,
  eligibilityEvidence: readonly EligibilityEvidence[],
): readonly SchedulerEvidence[] {
  const status = schedulerStatusFor(opportunity);
  const schedulerFields = new Set<SchedulerEvidence['field']>([
    'status',
    'deadline',
    'fee',
    'simultaneousSubmissions',
  ]);
  const out: SchedulerEvidence[] = [];
  for (const item of eligibilityEvidence) {
    if (
      item.field === 'status' ||
      item.field === 'deadline' ||
      item.field === 'fee' ||
      item.field === 'simultaneousSubmissions'
    ) {
      if (schedulerFields.has(item.field)) {
        out.push({
          opportunityId: opportunity.id,
          field: item.field,
          value: item.value,
          sourceUrl: item.sourceUrl,
          excerpt: item.excerpt,
          verifiedAt: item.verifiedAt,
          sourceType: item.sourceType,
          status: item.verificationStatus === 'verified' ? status : item.verificationStatus,
        });
      }
    }
  }
  const responseDays = SYNTHETIC_RESPONSE_DAYS[opportunity.id];
  const firstSource = opportunity.evidence[0];
  if (responseDays !== undefined && firstSource !== undefined && status === 'verified') {
    out.push({
      opportunityId: opportunity.id,
      field: 'responseTimeDays',
      value: responseDays,
      sourceUrl: firstSource.sourceUrl,
      excerpt: syntheticExcerpt('responseTimeDays', `${responseDays} calendar days (demo only)`),
      verifiedAt: firstSource.retrievedAt,
      sourceType: firstSource.sourceType,
      status: 'verified',
    });
  }
  return out;
}

function isEligibilityEvidence(value: unknown): value is EligibilityEvidence {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'field' in value &&
    'sourceUrl' in value &&
    'excerpt' in value &&
    'verifiedAt' in value &&
    'sourceType' in value &&
    'verificationStatus' in value
  );
}

/**
 * Load all fictional publisher-node presets as checkable entries with their
 * published synthetic evidence arrays.
 */
export function loadFictionalNodeEntries(): readonly DemoCheckableEntry[] {
  const entries: DemoCheckableEntry[] = [];
  for (const preset of FICTIONAL_NODE_PRESETS) {
    const validated = validatePeerGuidelinesArtifact(preset.guidelines);
    if (!validated.ok) continue;
    const opportunity = validated.value.opportunity;
    const eligibilityEvidence = validated.value.evidence.filter(isEligibilityEvidence);
    const schedulerEvidence = buildSyntheticSchedulerEvidence(opportunity, eligibilityEvidence);
    const responseDays = SYNTHETIC_RESPONSE_DAYS[opportunity.id];
    entries.push({
      sourceKind: 'publisher_node_demo',
      opportunity,
      eligibilityEvidence,
      schedulerEvidence,
      ...(responseDays !== undefined ? { responseTimeDays: responseDays } : {}),
    });
  }
  return entries;
}

/** Combine fictional publisher nodes and synthetic catalog records into one lookup map. */
export function buildDemoCheckableEntries(
  catalogOpportunities: readonly Opportunity[],
): readonly DemoCheckableEntry[] {
  const nodeEntries = loadFictionalNodeEntries();
  const catalogEntries: DemoCheckableEntry[] = catalogOpportunities.map((opportunity) => {
    const eligibilityEvidence = buildSyntheticEligibilityEvidence(opportunity);
    const schedulerEvidence = buildSyntheticSchedulerEvidence(opportunity, eligibilityEvidence);
    return {
      sourceKind: 'catalog_demo',
      opportunity,
      eligibilityEvidence,
      schedulerEvidence,
    };
  });
  return [...nodeEntries, ...catalogEntries];
}
