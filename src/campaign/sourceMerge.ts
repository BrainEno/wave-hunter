/**
 * Cross-Catalog Candidate Merging & Provenance Isolation.
 *
 * Combines:
 *   1. Locally curated built-in real publishers (`built_in_real`)
 *   2. User-created custom publishers (`custom_real`)
 *   3. Peer-attested non-synthetic remote OAW opportunities (`live_oaw_peer_attested`)
 *
 * Trust-boundary invariant:
 *   Remote OAW records with `synthetic === false` are explicitly labeled
 *   `live_oaw_peer_attested` — NEVER "independently verified" — because a remote
 *   node's own declaration is peer-attested and does not prove official
 *   publisher identity or authorization.
 *
 * Synthetic isolation invariant:
 *   Synthetic live OAW demo nodes (`record.synthetic === true`) are strictly
 *   isolated and counted in `excludedSyntheticLive` rather than mixed into
 *   real-publisher campaign recommendations.
 */

import type { Opportunity } from '../domain/opportunity';
import type { FederatedOpportunityRecord } from '../federation/types';

export type CampaignCandidateSource =
  'built_in_real' | 'custom_real' | 'live_oaw_peer_attested' | 'synthetic_demo';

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
    readonly liveOawPeerAttested: number;
    readonly excludedSyntheticLive: number;
    readonly skippedDuplicates: number;
  };
}

/**
 * Merge non-synthetic opportunity sources for Campaign Planning with strict
 * ID precedence (`built_in_real` > `custom_real` > `live_oaw_peer_attested`).
 */
export function mergeCampaignCandidateSources(
  input: CrossCatalogMergeInput,
): CrossCatalogMergeResult {
  const opportunities: Opportunity[] = [];
  const sourceById = new Map<string, CampaignCandidateSource>();
  const seenIds = new Set<string>();

  let builtInRealCount = 0;
  let customRealCount = 0;
  let liveOawPeerAttestedCount = 0;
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
    sourceById.set(record.opportunity.id, 'live_oaw_peer_attested');
    liveOawPeerAttestedCount += 1;
  }

  return {
    opportunities,
    sourceById,
    counts: {
      builtInReal: builtInRealCount,
      customReal: customRealCount,
      liveOawPeerAttested: liveOawPeerAttestedCount,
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
 * Merge all available opportunities for the OAW Synthetic Preview Studio,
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
