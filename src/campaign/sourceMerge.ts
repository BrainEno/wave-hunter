/**
 * Cross-Catalog Candidate Merging & Provenance Isolation.
 *
 * Combines built-in curated real publishers, user-created custom publishers,
 * and verified non-synthetic live OAW opportunities into a single deduplicated
 * collection without ever promoting synthetic demo/fictional records into
 * real-publisher campaign recommendations.
 */

import type { Opportunity } from '../domain/opportunity';
import type { FederatedOpportunityRecord } from '../federation/types';

export type CampaignCandidateSource = 'built_in_real' | 'custom_real' | 'live_oaw_verified';

export interface CrossCatalogMergeInput {
  readonly builtInReal: readonly Opportunity[];
  readonly customReal: readonly Opportunity[];
  readonly liveRecords: readonly FederatedOpportunityRecord[];
}

export interface CrossCatalogMergeResult {
  readonly opportunities: readonly Opportunity[];
  readonly sourceById: ReadonlyMap<string, CampaignCandidateSource>;
  readonly counts: {
    readonly builtInReal: number;
    readonly customReal: number;
    readonly liveOawVerified: number;
    readonly excludedSyntheticLive: number;
    readonly skippedDuplicates: number;
  };
}

/**
 * Merge all genuine (non-synthetic) opportunity sources for Campaign Planning:
 *   1. Built-in curated real publishers (highest ID precedence, never shadowed)
 *   2. User-created custom real publishers
 *   3. Non-synthetic live OAW publisher node opportunities (`record.synthetic === false`)
 *
 * Synthetic live OAW demo nodes (`record.synthetic === true`) are strictly
 * isolated and counted in `excludedSyntheticLive` rather than mixed into real
 * submission recommendations.
 */
export function mergeCampaignCandidateSources(
  input: CrossCatalogMergeInput,
): CrossCatalogMergeResult {
  const opportunities: Opportunity[] = [];
  const sourceById = new Map<string, CampaignCandidateSource>();
  const seenIds = new Set<string>();

  let builtInRealCount = 0;
  let customRealCount = 0;
  let liveOawVerifiedCount = 0;
  let excludedSyntheticLive = 0;
  let skippedDuplicates = 0;

  for (const opp of input.builtInReal) {
    if (seenIds.has(opp.id)) {
      skippedDuplicates += 1;
      continue;
    }
    seenIds.add(opp.id);
    opportunities.push(opp);
    sourceById.set(opp.id, 'built_in_real');
    builtInRealCount += 1;
  }

  for (const opp of input.customReal) {
    if (seenIds.has(opp.id)) {
      skippedDuplicates += 1;
      continue;
    }
    seenIds.add(opp.id);
    opportunities.push(opp);
    sourceById.set(opp.id, 'custom_real');
    customRealCount += 1;
  }

  for (const record of input.liveRecords) {
    if (record.synthetic) {
      excludedSyntheticLive += 1;
      continue;
    }
    if (seenIds.has(record.opportunity.id)) {
      skippedDuplicates += 1;
      continue;
    }
    seenIds.add(record.opportunity.id);
    opportunities.push(record.opportunity);
    sourceById.set(record.opportunity.id, 'live_oaw_verified');
    liveOawVerifiedCount += 1;
  }

  return {
    opportunities,
    sourceById,
    counts: {
      builtInReal: builtInRealCount,
      customReal: customRealCount,
      liveOawVerified: liveOawVerifiedCount,
      excludedSyntheticLive,
      skippedDuplicates,
    },
  };
}

export interface NodeStudioSourceGroup {
  readonly groupId: 'built_in_real' | 'custom_real' | 'live_oaw' | 'synthetic_demo';
  readonly opportunities: readonly Opportunity[];
}

/**
 * Merge all available opportunities for the OAW Synthetic Fixture Studio,
 * deduplicated by ID while preserving explicit provenance groupings.
 */
export function buildNodeStudioSourceGroups(input: {
  readonly builtInReal: readonly Opportunity[];
  readonly customReal: readonly Opportunity[];
  readonly liveRecords: readonly FederatedOpportunityRecord[];
  readonly syntheticDemo: readonly Opportunity[];
}): readonly NodeStudioSourceGroup[] {
  const seen = new Set<string>();
  const dedup = (items: readonly Opportunity[]): Opportunity[] => {
    const out: Opportunity[] = [];
    for (const item of items) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
    return out;
  };

  const groups: NodeStudioSourceGroup[] = [
    { groupId: 'built_in_real', opportunities: dedup(input.builtInReal) },
    { groupId: 'custom_real', opportunities: dedup(input.customReal) },
    {
      groupId: 'live_oaw',
      opportunities: dedup(input.liveRecords.map((r) => r.opportunity)),
    },
    { groupId: 'synthetic_demo', opportunities: dedup(input.syntheticDemo) },
  ];

  return groups.filter((g) => g.opportunities.length > 0);
}
