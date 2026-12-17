/**
 * Site action contract and registry for the Open Agentic Web interoperability
 * surface.
 *
 * A "site action" is a capability owned by this site and registered with a
 * browser agent runtime. Each action declares its name, purpose, JSON Schema
 * input, effect classification, and a handler. Read-only actions run without
 * extra confirmation; write and irreversible actions require visitor approval
 * (the confirmation gate itself is provided by the runtime, which is out of
 * scope for this first slice — see ADR-0004).
 *
 * These handlers are thin adapters over the validated catalog service. Agent
 * tool arguments are untrusted, so each handler re-validates its input before
 * executing. Enum fields are compared against the real allowed values, not just
 * checked for string type.
 */

import type { Genre, Opportunity, OpportunityType, OpportunityStatus } from '../domain/opportunity';
import { GENRES, OPPORTUNITY_STATUSES, OPPORTUNITY_TYPES } from '../domain/opportunity';
import { searchOpportunities, findOpportunityById } from '../domain/catalog';
import type { ValidationResult } from '../domain/validation';
import { failure, success, isRecord, type ValidationError } from '../domain/validation';
import type { JsonSchema } from '../domain/jsonSchema';

/** Effect classification drives runtime confirmation behavior. */
export type ActionEffect = 'read' | 'write' | 'irreversible';

/** Input for the `search_opportunities` action. */
export interface SearchOpportunitiesInput {
  readonly search: string;
  readonly genre: Genre | 'all';
  readonly status: OpportunityStatus | 'all';
  readonly type: OpportunityType | 'all';
  readonly deadline: 'all' | 'known' | 'unknown';
}

/** Input for the `get_opportunity` action. */
export interface GetOpportunityInput {
  readonly id: string;
}

/** Provenance returned with an agent-facing catalog result. */
export interface OpportunityEvidenceSummary {
  readonly sourceId: string;
  readonly sourceUrl: string;
  readonly sourceType: Opportunity['evidence'][number]['sourceType'];
  readonly excerpt: string | null;
  readonly retrievedAt: string;
  readonly verifiedAt: string;
  readonly freshnessDays: number;
  readonly verificationMethod: string;
}

/** A bounded summary with explicit evidence and freshness metadata. */
export interface OpportunitySummary {
  readonly id: string;
  readonly title: string;
  readonly publisher: string;
  readonly status: OpportunityStatus;
  readonly genres: readonly Genre[];
  readonly deadline: Opportunity['deadline'];
  readonly freshnessDays: number;
  readonly evidence: readonly OpportunityEvidenceSummary[];
}

/** Full validated opportunity record with record-level freshness. */
export type OpportunityDetail = Omit<Opportunity, 'evidence'> & {
  readonly freshnessDays: number;
  readonly evidence: readonly OpportunityEvidenceSummary[];
};

/** Handler signature: validate input, operate on the catalog, return result. */
export type SiteActionHandler<TInput, TOutput> = (
  input: TInput,
  catalog: readonly Opportunity[],
) => ValidationResult<TOutput>;

/** A registered site action definition. */
export interface SiteActionDefinition<TInput, TOutput> {
  readonly name: string;
  readonly description: string;
  readonly effect: ActionEffect;
  readonly inputSchema: JsonSchema;
  readonly handler: SiteActionHandler<TInput, TOutput>;
}

const ALL_GENRES: readonly (Genre | 'all')[] = ['all', ...GENRES];
const ALL_STATUSES: readonly (OpportunityStatus | 'all')[] = ['all', ...OPPORTUNITY_STATUSES];
const ALL_TYPES: readonly (OpportunityType | 'all')[] = ['all', ...OPPORTUNITY_TYPES];
const ALL_DEADLINES: readonly ('all' | 'known' | 'unknown')[] = ['all', 'known', 'unknown'];
const SEARCH_KEYS = new Set(['search', 'genre', 'status', 'type', 'deadline']);

function selectEnum<T extends string>(
  raw: unknown,
  allowed: readonly T[],
  path: string,
  errors: ValidationError[],
  fallback: T,
): T {
  if (raw === undefined || raw === null) {
    return fallback;
  }
  if (typeof raw !== 'string') {
    errors.push({ path, message: `Expected a string but received ${typeof raw}.` });
    return fallback;
  }
  const match = allowed.find((candidate) => candidate === raw);
  if (match === undefined) {
    errors.push({
      path,
      message: `Expected one of [${allowed.join(', ')}] but received ${JSON.stringify(raw)}.`,
    });
    return fallback;
  }
  return match;
}

function validateSearchInput(input: unknown): ValidationResult<SearchOpportunitiesInput> {
  const errors: ValidationError[] = [];
  if (!isRecord(input)) {
    return failure<SearchOpportunitiesInput>([{ path: 'input', message: 'Expected an object.' }]);
  }
  for (const key of Object.keys(input)) {
    if (!SEARCH_KEYS.has(key)) errors.push({ path: key, message: `Unknown input field: ${key}.` });
  }
  const searchRaw = input['search'];
  let search: string | undefined;
  if (typeof searchRaw !== 'string') {
    errors.push({ path: 'search', message: 'Expected a string.' });
  } else {
    search = searchRaw;
  }
  const genre = selectEnum(input['genre'], ALL_GENRES, 'genre', errors, 'all');
  const status = selectEnum(input['status'], ALL_STATUSES, 'status', errors, 'all');
  const type = selectEnum(input['type'], ALL_TYPES, 'type', errors, 'all');
  const deadline = selectEnum(input['deadline'], ALL_DEADLINES, 'deadline', errors, 'all');
  if (errors.length > 0 || search === undefined) {
    return failure<SearchOpportunitiesInput>(errors);
  }
  return success({ search, genre, status, type, deadline });
}

function validateGetInput(input: unknown): ValidationResult<GetOpportunityInput> {
  const errors: ValidationError[] = [];
  if (!isRecord(input)) {
    return failure<GetOpportunityInput>([{ path: 'input', message: 'Expected an object.' }]);
  }
  for (const key of Object.keys(input)) {
    if (key !== 'id') errors.push({ path: key, message: `Unknown input field: ${key}.` });
  }
  const idRaw = input['id'];
  let id: string | undefined;
  if (typeof idRaw !== 'string' || idRaw.trim().length === 0) {
    errors.push({ path: 'id', message: 'Expected a non-empty string id.' });
  } else {
    id = idRaw;
  }
  if (errors.length > 0 || id === undefined) {
    return failure<GetOpportunityInput>(errors);
  }
  return success({ id });
}

function freshnessDays(verifiedAt: string, now = Date.now()): number {
  return Math.floor((now - Date.parse(verifiedAt)) / 86_400_000);
}

function toEvidenceSummaries(
  opportunity: Opportunity,
  ageDays: number,
): OpportunityEvidenceSummary[] {
  return opportunity.evidence.map((evidence) => ({
    sourceId: evidence.sourceId,
    sourceUrl: evidence.sourceUrl,
    sourceType: evidence.sourceType,
    excerpt: evidence.excerpt ?? null,
    retrievedAt: evidence.retrievedAt,
    verifiedAt: opportunity.lastVerifiedAt,
    freshnessDays: ageDays,
    verificationMethod: evidence.verificationMethod,
  }));
}

function toSummary(opportunity: Opportunity): OpportunitySummary {
  const ageDays = freshnessDays(opportunity.lastVerifiedAt);
  return {
    id: opportunity.id,
    title: opportunity.title,
    publisher: opportunity.publisher,
    status: opportunity.status,
    genres: opportunity.genres,
    deadline: opportunity.deadline,
    freshnessDays: ageDays,
    evidence: toEvidenceSummaries(opportunity, ageDays),
  };
}

function toDetail(opportunity: Opportunity): OpportunityDetail {
  const ageDays = freshnessDays(opportunity.lastVerifiedAt);
  return {
    ...opportunity,
    freshnessDays: ageDays,
    evidence: toEvidenceSummaries(opportunity, ageDays),
  };
}

/** The `search_opportunities` action: deterministic filter over the catalog. */
export const searchOpportunitiesAction: SiteActionDefinition<unknown, OpportunitySummary[]> = {
  name: 'search_opportunities',
  description:
    'Search and filter literary submission opportunities by text, genre, status, type, and deadline.',
  effect: 'read',
  inputSchema: {
    type: 'object',
    required: ['search'],
    additionalProperties: false,
    properties: {
      search: { type: 'string' },
      genre: { type: 'string', enum: ALL_GENRES },
      status: { type: 'string', enum: ALL_STATUSES },
      type: { type: 'string', enum: ALL_TYPES },
      deadline: { type: 'string', enum: ALL_DEADLINES },
    },
  },
  handler: (rawInput, catalog) => {
    const parsed = validateSearchInput(rawInput);
    if (!parsed.ok) {
      return failure<OpportunitySummary[]>(parsed.errors);
    }
    return success(searchOpportunities(catalog, parsed.value).map(toSummary));
  },
};

/** The `get_opportunity` action: fetch a single full opportunity by id. */
export const getOpportunityAction: SiteActionDefinition<unknown, OpportunityDetail | null> = {
  name: 'get_opportunity',
  description: 'Return the full detail record for a single opportunity by its id.',
  effect: 'read',
  inputSchema: {
    type: 'object',
    required: ['id'],
    additionalProperties: false,
    properties: {
      id: { type: 'string' },
    },
  },
  handler: (rawInput, catalog) => {
    const parsed = validateGetInput(rawInput);
    if (!parsed.ok) {
      return failure<OpportunityDetail | null>(parsed.errors);
    }
    const found = findOpportunityById(catalog, parsed.value.id);
    return success(found === undefined ? null : toDetail(found));
  },
};

/** All site actions registered by this site. */
export const SITE_ACTIONS: readonly SiteActionDefinition<unknown, unknown>[] = [
  searchOpportunitiesAction,
  getOpportunityAction,
];

/** Look up a registered action by name, or `undefined` when absent. */
export function getSiteAction(name: string): SiteActionDefinition<unknown, unknown> | undefined {
  return SITE_ACTIONS.find((action) => action.name === name);
}
