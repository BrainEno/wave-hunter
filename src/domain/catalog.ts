/**
 * Opportunity catalog: query parsing, validation, and deterministic filtering.
 *
 * Filtering and search operate on validated `Opportunity` records. Query
 * parameters from the URL are untrusted input and are validated here before
 * they drive any data selection.
 */

import type { Genre, Opportunity, OpportunityType, OpportunityStatus } from './opportunity';
import { GENRES, OPPORTUNITY_STATUSES, OPPORTUNITY_TYPES } from './opportunity';
import type { ValidationResult } from './validation';
import { failure, success, type ValidationError } from './validation';

/** A validated, normalized set of catalog filters. */
export interface CatalogQuery {
  readonly search: string;
  readonly genre: Genre | 'all';
  readonly status: OpportunityStatus | 'all';
  readonly type: OpportunityType | 'all';
  readonly deadline: 'all' | 'known' | 'unknown';
}

export const DEFAULT_QUERY: CatalogQuery = {
  search: '',
  genre: 'all',
  status: 'all',
  type: 'all',
  deadline: 'all',
};

const DEADLINE_FILTERS = ['all', 'known', 'unknown'] as const;
type DeadlineFilter = (typeof DEADLINE_FILTERS)[number];

function parseGenre(raw: string | null, errors: ValidationError[]): Genre | 'all' {
  if (raw === null || raw === '') return 'all';
  if (raw === 'all') return 'all';
  const match = GENRES.find((genre) => genre === raw);
  if (match !== undefined) {
    return match;
  }
  errors.push({ path: 'genre', message: `Unknown genre filter: ${raw}.` });
  return 'all';
}

function parseStatus(raw: string | null, errors: ValidationError[]): OpportunityStatus | 'all' {
  if (raw === null || raw === '') return 'all';
  if (raw === 'all') return 'all';
  const match = OPPORTUNITY_STATUSES.find((status) => status === raw);
  if (match !== undefined) {
    return match;
  }
  errors.push({ path: 'status', message: `Unknown status filter: ${raw}.` });
  return 'all';
}

function parseType(raw: string | null, errors: ValidationError[]): OpportunityType | 'all' {
  if (raw === null || raw === '') return 'all';
  if (raw === 'all') return 'all';
  const match = OPPORTUNITY_TYPES.find((type) => type === raw);
  if (match !== undefined) {
    return match;
  }
  errors.push({ path: 'type', message: `Unknown opportunity type filter: ${raw}.` });
  return 'all';
}

function parseDeadline(raw: string | null, errors: ValidationError[]): DeadlineFilter {
  if (raw === null || raw === '') return 'all';
  const match = DEADLINE_FILTERS.find((filter) => filter === raw);
  if (match !== undefined) {
    return match;
  }
  errors.push({ path: 'deadline', message: `Unknown deadline filter: ${raw}.` });
  return 'all';
}

/**
 * Parse and validate catalog filters from URL query parameters.
 * Unknown or malformed values produce a failed result instead of silently
 * falling back, so bad links surface an actionable error.
 */
export function parseCatalogQuery(searchParams: URLSearchParams): ValidationResult<CatalogQuery> {
  const errors: ValidationError[] = [];
  const search = searchParams.get('q') ?? '';
  const query: CatalogQuery = {
    search,
    genre: parseGenre(searchParams.get('genre'), errors),
    status: parseStatus(searchParams.get('status'), errors),
    type: parseType(searchParams.get('type'), errors),
    deadline: parseDeadline(searchParams.get('deadline'), errors),
  };
  if (errors.length > 0) {
    return failure<CatalogQuery>(errors);
  }
  return success(query);
}

/** Case-insensitive substring search across title, publisher, and summary. */
function matchesSearch(opportunity: Opportunity, needle: string): boolean {
  const haystack = [
    opportunity.title,
    opportunity.publisher,
    opportunity.submissionRequirementsSummary,
  ]
    .join('\n')
    .toLowerCase();
  return haystack.includes(needle);
}

/** Apply every filter in the query to a catalog and return matches. */
export function filterOpportunities(
  catalog: readonly Opportunity[],
  query: CatalogQuery,
): Opportunity[] {
  const needle = query.search.trim().toLowerCase();
  return catalog.filter((opportunity) => {
    if (needle !== '' && !matchesSearch(opportunity, needle)) {
      return false;
    }
    if (query.genre !== 'all' && !opportunity.genres.includes(query.genre)) {
      return false;
    }
    if (query.status !== 'all' && opportunity.status !== query.status) {
      return false;
    }
    if (query.type !== 'all' && opportunity.opportunityType !== query.type) {
      return false;
    }
    if (query.deadline === 'known' && opportunity.deadline.kind !== 'known') {
      return false;
    }
    if (query.deadline === 'unknown' && opportunity.deadline.kind !== 'unknown') {
      return false;
    }
    return true;
  });
}

function deadlineSortKey(opportunity: Opportunity): number {
  if (opportunity.deadline.kind === 'known') {
    return Date.parse(opportunity.deadline.at);
  }
  return Number.POSITIVE_INFINITY;
}

/**
 * Sort results: opportunities with a known deadline first (earliest first),
 * then unknown deadlines, then alphabetically by title for stable ordering.
 */
export function sortOpportunities(catalog: readonly Opportunity[]): Opportunity[] {
  return [...catalog].sort((a, b) => {
    const byDeadline = deadlineSortKey(a) - deadlineSortKey(b);
    if (byDeadline !== 0) return byDeadline;
    return a.title.localeCompare(b.title);
  });
}

/** Convenience entry point: filter, then sort, for the discovery view. */
export function searchOpportunities(
  catalog: readonly Opportunity[],
  query: CatalogQuery,
): Opportunity[] {
  return sortOpportunities(filterOpportunities(catalog, query));
}

/** Find a single opportunity by id, returning `undefined` when absent. */
export function findOpportunityById(
  catalog: readonly Opportunity[],
  id: string,
): Opportunity | undefined {
  return catalog.find((opportunity) => opportunity.id === id);
}
