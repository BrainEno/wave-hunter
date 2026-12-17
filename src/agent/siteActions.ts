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
 * executing.
 */

import type { Genre, Opportunity, OpportunityType, OpportunityStatus } from '../domain/opportunity';
import { searchOpportunities, findOpportunityById } from '../domain/catalog';
import type { ValidationResult } from '../domain/validation';
import { failure, success, type ValidationError } from '../domain/validation';

/** A minimal, typed subset of JSON Schema used for action input declarations. */
export type JsonSchema =
  | {
      readonly type: 'object';
      readonly properties?: Readonly<Record<string, JsonSchema>>;
      readonly required?: readonly string[];
    }
  | { readonly type: 'array'; readonly items: JsonSchema }
  | { readonly type: 'string' }
  | { readonly type: 'number' }
  | { readonly type: 'integer' }
  | { readonly type: 'boolean' }
  | { readonly type: 'enum'; readonly enum: readonly string[] };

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

/** A bounded summary of an opportunity for agent-facing search results. */
export interface OpportunitySummary {
  readonly id: string;
  readonly title: string;
  readonly publisher: string;
  readonly status: OpportunityStatus;
  readonly genres: readonly Genre[];
  readonly deadline: Opportunity['deadline'];
}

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

function validateSearchInput(input: unknown): ValidationResult<SearchOpportunitiesInput> {
  const errors: ValidationError[] = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return failure<SearchOpportunitiesInput>([{ path: 'input', message: 'Expected an object.' }]);
  }
  const record = input as Record<string, unknown>;
  const search = record['search'];
  const genre = record['genre'];
  const status = record['status'];
  const type = record['type'];
  const deadline = record['deadline'];

  if (typeof search !== 'string') {
    errors.push({ path: 'search', message: 'Expected a string.' });
  }
  if (genre !== undefined && genre !== 'all' && !(typeof genre === 'string')) {
    errors.push({ path: 'genre', message: 'Expected a string or "all".' });
  }
  if (status !== undefined && status !== 'all' && !(typeof status === 'string')) {
    errors.push({ path: 'status', message: 'Expected a string or "all".' });
  }
  if (type !== undefined && type !== 'all' && !(typeof type === 'string')) {
    errors.push({ path: 'type', message: 'Expected a string or "all".' });
  }
  if (deadline !== undefined && deadline !== 'all' && !(typeof deadline === 'string')) {
    errors.push({ path: 'deadline', message: 'Expected a string or "all".' });
  }
  if (errors.length > 0) {
    return failure<SearchOpportunitiesInput>(errors);
  }
  return success({
    search: search as string,
    genre: (genre ?? 'all') as Genre | 'all',
    status: (status ?? 'all') as OpportunityStatus | 'all',
    type: (type ?? 'all') as OpportunityType | 'all',
    deadline: (deadline ?? 'all') as 'all' | 'known' | 'unknown',
  });
}

function validateGetInput(input: unknown): ValidationResult<GetOpportunityInput> {
  const errors: ValidationError[] = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return failure<GetOpportunityInput>([{ path: 'input', message: 'Expected an object.' }]);
  }
  const id = (input as Record<string, unknown>)['id'];
  if (typeof id !== 'string' || id.trim().length === 0) {
    errors.push({ path: 'id', message: 'Expected a non-empty string id.' });
  }
  if (errors.length > 0) {
    return failure<GetOpportunityInput>(errors);
  }
  return success({ id: id as string });
}

function toSummary(opportunity: Opportunity): OpportunitySummary {
  return {
    id: opportunity.id,
    title: opportunity.title,
    publisher: opportunity.publisher,
    status: opportunity.status,
    genres: opportunity.genres,
    deadline: opportunity.deadline,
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
    properties: {
      search: { type: 'string' },
      genre: {
        type: 'enum',
        enum: [
          'all',
          'fiction',
          'poetry',
          'nonfiction',
          'translation',
          'flash',
          'speculative',
          'literary',
        ],
      },
      status: { type: 'enum', enum: ['all', 'open', 'closed', 'paused', 'unknown'] },
      type: {
        type: 'enum',
        enum: ['all', 'magazine', 'publisher', 'contest', 'anthology', 'other'],
      },
      deadline: { type: 'enum', enum: ['all', 'known', 'unknown'] },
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
export const getOpportunityAction: SiteActionDefinition<unknown, Opportunity | null> = {
  name: 'get_opportunity',
  description: 'Return the full detail record for a single opportunity by its id.',
  effect: 'read',
  inputSchema: {
    type: 'object',
    required: ['id'],
    properties: {
      id: { type: 'string' },
    },
  },
  handler: (rawInput, catalog) => {
    const parsed = validateGetInput(rawInput);
    if (!parsed.ok) {
      return failure<Opportunity | null>(parsed.errors);
    }
    const found = findOpportunityById(catalog, parsed.value.id);
    return success(found ?? null);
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
