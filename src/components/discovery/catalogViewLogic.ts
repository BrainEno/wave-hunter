/**
 * Pure deterministic quick-filter preset & sorting logic for WaveHunter's
 * multi-view Discovery gallery (Editorial Split, Magazine Grid, Quick Table).
 */

import type { Opportunity } from '../../domain/opportunity';

export type CatalogViewMode = 'split' | 'grid' | 'table';

export type CatalogQuickFilterId =
  'fee_free_open' | 'simultaneous_ok' | 'verified_only' | 'open_only';

export type CatalogSortMode = 'default' | 'publisher_az' | 'deadline_soonest' | 'word_count_desc';

/** Check whether an opportunity satisfies a given quick-filter preset. */
export function matchesQuickFilter(
  opportunity: Opportunity,
  filterId: CatalogQuickFilterId,
): boolean {
  switch (filterId) {
    case 'fee_free_open':
      return (
        opportunity.status === 'open' &&
        opportunity.fee.kind === 'known' &&
        opportunity.fee.amount === 0
      );
    case 'simultaneous_ok':
      return opportunity.simultaneousSubmissions === 'allowed';
    case 'verified_only':
      return opportunity.verificationStatus === 'verified';
    case 'open_only':
      return opportunity.status === 'open';
  }
}

/** Count how many opportunities match each quick-filter preset. */
export function countQuickFilterMatches(
  opportunities: readonly Opportunity[],
): Readonly<Record<CatalogQuickFilterId, number>> {
  return {
    open_only: opportunities.filter((o) => matchesQuickFilter(o, 'open_only')).length,
    fee_free_open: opportunities.filter((o) => matchesQuickFilter(o, 'fee_free_open')).length,
    simultaneous_ok: opportunities.filter((o) => matchesQuickFilter(o, 'simultaneous_ok')).length,
    verified_only: opportunities.filter((o) => matchesQuickFilter(o, 'verified_only')).length,
  };
}

/** Apply active quick filters and deterministic sort order without mutating input. */
export function applyCatalogViewTransforms(
  opportunities: readonly Opportunity[],
  activeFilters: readonly CatalogQuickFilterId[],
  sortMode: CatalogSortMode,
): readonly Opportunity[] {
  const filtered =
    activeFilters.length === 0
      ? [...opportunities]
      : opportunities.filter((opp) =>
          activeFilters.every((filterId) => matchesQuickFilter(opp, filterId)),
        );

  if (sortMode === 'default') {
    return filtered;
  }

  if (sortMode === 'publisher_az') {
    return filtered.sort((a, b) => a.publisher.localeCompare(b.publisher));
  }

  if (sortMode === 'deadline_soonest') {
    return filtered.sort((a, b) => {
      const aTime =
        a.deadline.kind === 'known' ? Date.parse(a.deadline.at) : Number.MAX_SAFE_INTEGER;
      const bTime =
        b.deadline.kind === 'known' ? Date.parse(b.deadline.at) : Number.MAX_SAFE_INTEGER;
      if (aTime !== bTime) return aTime - bTime;
      return a.publisher.localeCompare(b.publisher);
    });
  }

  return filtered.sort((a, b) => {
    const aMax = a.wordCount.kind === 'known' ? (a.wordCount.max ?? 0) : -1;
    const bMax = b.wordCount.kind === 'known' ? (b.wordCount.max ?? 0) : -1;
    if (aMax !== bMax) return bMax - aMax;
    return a.publisher.localeCompare(b.publisher);
  });
}
