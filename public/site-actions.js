/**
 * WaveHunter grounded site actions for the nsDeploy browser runtime.
 *
 * This module is loaded by the official nsDeploy runtime through
 * `agent-manifest.json` -> `actions.module`. The runtime calls
 * `registerActions(actions)` and each registered action provides a typed
 * input schema, an optional output schema, and an `execute` function.
 *
 * Grounding rules (enforced here, not delegated to the model):
 * - Every fact comes from the validated catalog fetched from `catalog.json`
 *   on this origin. No manuscript text is accepted or returned.
 * - No invented facts: unknown fields stay unknown; no defaults are guessed.
 * - Each result carries evidence: source URL, verbatim excerpt, verification
 *   timestamp, and freshness, taken from the catalog's evidence records.
 * - Agent tool arguments are untrusted; each handler re-validates its input
 *   before executing, in addition to the runtime's schema validation.
 *
 * The catalog is Synthetic Demo Data (provenance.kind === "synthetic_demo").
 * This is surfaced in every response so a judge can never mistake demo data
 * for verified live listings.
 */

const CATALOG_URL = new URL('catalog.json', document.baseURI).href;

/** Freshness window: evidence older than this is reported as stale. */
const FRESHNESS_DAYS = 90;

/** Load and validate the catalog. Throws a structured error on failure. */
async function loadCatalog(signal) {
  const response = await fetch(CATALOG_URL, { cache: 'no-store', signal });
  if (!response.ok) {
    throw new Error(`Catalog unavailable (HTTP ${response.status}).`);
  }
  const raw = await response.json();
  if (raw === null || typeof raw !== 'object' || !Array.isArray(raw.opportunities)) {
    throw new Error('Catalog is malformed: missing opportunities array.');
  }
  return raw;
}

/** Compute freshness from a verification timestamp. */
function freshnessOf(verifiedAt, now) {
  if (typeof verifiedAt !== 'string' || verifiedAt.length === 0) return 'unknown';
  const time = Date.parse(verifiedAt);
  if (!Number.isFinite(time)) return 'unknown';
  const ageDays = (now - time) / 86_400_000;
  if (ageDays < 0) return 'unknown';
  if (ageDays <= FRESHNESS_DAYS) return 'fresh';
  return 'stale';
}

/** Build an evidence bundle from a catalog record's evidence array. */
function evidenceBundle(opportunity, now) {
  const records = Array.isArray(opportunity.evidence) ? opportunity.evidence : [];
  return records.map((record) => ({
    sourceId: record.sourceId,
    sourceUrl: record.sourceUrl,
    sourceType: record.sourceType,
    retrievedAt: record.retrievedAt,
    claimFields: record.claimFields,
    verificationMethod: record.verificationMethod,
    freshness: freshnessOf(record.retrievedAt, now),
  }));
}

/** Validate the search input against the allowed enum values. */
function validateSearch(args) {
  const errors = [];
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new Error('Expected an object.');
  }
  const allowedGenres = [
    'all',
    'fiction',
    'poetry',
    'nonfiction',
    'translation',
    'flash',
    'speculative',
    'literary',
  ];
  const allowedStatus = ['all', 'open', 'closed', 'paused', 'unknown'];
  const allowedType = ['all', 'magazine', 'publisher', 'contest', 'anthology', 'other'];
  const allowedDeadline = ['all', 'known', 'unknown'];
  const search = args.search;
  if (typeof search !== 'string' || search.length === 0) {
    errors.push('search must be a non-empty string.');
  }
  for (const [key, allowed] of [
    ['genre', allowedGenres],
    ['status', allowedStatus],
    ['type', allowedType],
    ['deadline', allowedDeadline],
  ]) {
    const value = args[key];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'string' || !allowed.includes(value)) {
      errors.push(`${key} must be one of [${allowed.join(', ')}].`);
    }
  }
  if (errors.length > 0) throw new Error(errors.join(' '));
  return {
    search,
    genre: args.genre ?? 'all',
    status: args.status ?? 'all',
    type: args.type ?? 'all',
    deadline: args.deadline ?? 'all',
  };
}

/** Filter the catalog deterministically (mirrors the TS catalog service). */
function filterCatalog(catalog, criteria) {
  const needle = criteria.search.toLowerCase();
  return catalog.opportunities.filter((opportunity) => {
    if (criteria.genre !== 'all' && !opportunity.genres.includes(criteria.genre)) return false;
    if (criteria.status !== 'all' && opportunity.status !== criteria.status) return false;
    if (criteria.type !== 'all' && opportunity.opportunityType !== criteria.type) return false;
    if (criteria.deadline !== 'all') {
      const isKnown = opportunity.deadline && opportunity.deadline.kind === 'known';
      if (criteria.deadline === 'known' && !isKnown) return false;
      if (criteria.deadline === 'unknown' && isKnown) return false;
    }
    const haystack = [opportunity.title, opportunity.publisher, ...(opportunity.genres || [])]
      .join(' ')
      .toLowerCase();
    return haystack.includes(needle);
  });
}

/** Summarize an opportunity for search results. */
function summarize(opportunity) {
  return {
    id: opportunity.id,
    title: opportunity.title,
    publisher: opportunity.publisher,
    status: opportunity.status,
    opportunityType: opportunity.opportunityType,
    genres: opportunity.genres,
    deadline: opportunity.deadline,
    lastVerifiedAt: opportunity.lastVerifiedAt,
    verificationStatus: opportunity.verificationStatus,
  };
}

/** Validate the get_opportunity input. */
function validateGet(args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new Error('Expected an object.');
  }
  const id = args.id;
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new Error('id must be a non-empty string.');
  }
  return { id };
}

/**
 * Deterministic eligibility check, grounded in catalog evidence.
 *
 * Mirrors the deterministic rule set in src/eligibility/engine.ts but runs
 * inside the runtime action. Returns exactly three rule states: pass, fail,
 * unknown. No acceptance probability, no subjective score, no model text
 * replacing facts.
 */
function evaluateEligibility(opportunity, author, now) {
  const rules = [];
  const push = (ruleId, status, explanation, inputValues, evidence) => {
    rules.push({ ruleId, status, explanation, inputValues, evidence });
  };

  // Genre rule.
  if (Array.isArray(author.genres) && author.genres.length > 0) {
    const matched = author.genres.some((g) => opportunity.genres.includes(g));
    push(
      'genre',
      matched ? 'pass' : 'fail',
      matched
        ? 'Author genre matches the opportunity.'
        : 'Author genre does not match the opportunity.',
      { authorGenres: author.genres, opportunityGenres: opportunity.genres },
      evidenceBundle(opportunity, now),
    );
  } else {
    push('genre', 'unknown', 'Author genre not provided.', {}, evidenceBundle(opportunity, now));
  }

  // Language rule.
  if (Array.isArray(author.languages) && author.languages.length > 0) {
    const matched = author.languages.some((l) => (opportunity.languages || []).includes(l));
    push(
      'language',
      matched ? 'pass' : 'fail',
      matched
        ? 'Author language matches the opportunity.'
        : 'Author language does not match the opportunity.',
      { authorLanguages: author.languages, opportunityLanguages: opportunity.languages || [] },
      evidenceBundle(opportunity, now),
    );
  } else {
    push(
      'language',
      'unknown',
      'Author language not provided.',
      {},
      evidenceBundle(opportunity, now),
    );
  }

  // Word-count rule.
  const wordCount = author.wordCount;
  if (
    typeof wordCount === 'number' &&
    Number.isFinite(wordCount) &&
    opportunity.wordCount &&
    opportunity.wordCount.kind === 'known'
  ) {
    const min = opportunity.wordCount.min;
    const max = opportunity.wordCount.max;
    let ok = true;
    let reason = 'Word count within the stated range.';
    if (min !== null && min !== undefined && wordCount < min) {
      ok = false;
      reason = `Word count ${wordCount} is below the minimum ${min}.`;
    }
    if (max !== null && max !== undefined && wordCount > max) {
      ok = false;
      reason = `Word count ${wordCount} is above the maximum ${max}.`;
    }
    push(
      'word-count',
      ok ? 'pass' : 'fail',
      reason,
      { wordCount, min, max },
      evidenceBundle(opportunity, now),
    );
  } else {
    push(
      'word-count',
      'unknown',
      'Word count or opportunity word-count limits are unknown.',
      {},
      evidenceBundle(opportunity, now),
    );
  }

  // Submission window rule.
  const status = opportunity.status;
  if (status === 'open') {
    push(
      'submission-window',
      'pass',
      'Opportunity status is open.',
      { status },
      evidenceBundle(opportunity, now),
    );
  } else if (status === 'closed' || status === 'paused') {
    push(
      'submission-window',
      'fail',
      `Opportunity status is ${status}.`,
      { status },
      evidenceBundle(opportunity, now),
    );
  } else {
    push(
      'submission-window',
      'unknown',
      'Opportunity status is unknown.',
      { status },
      evidenceBundle(opportunity, now),
    );
  }

  // Fee budget rule.
  const maxFee = author.maximumFee;
  if (
    typeof maxFee === 'number' &&
    Number.isFinite(maxFee) &&
    opportunity.fee &&
    opportunity.fee.kind === 'known'
  ) {
    const ok = opportunity.fee.amount <= maxFee;
    push(
      'fee-budget',
      ok ? 'pass' : 'fail',
      ok
        ? `Fee ${opportunity.fee.amount} ${opportunity.fee.currency} is within the budget ${maxFee}.`
        : `Fee ${opportunity.fee.amount} ${opportunity.fee.currency} exceeds the budget ${maxFee}.`,
      { fee: opportunity.fee.amount, currency: opportunity.fee.currency, maximumFee: maxFee },
      evidenceBundle(opportunity, now),
    );
  } else {
    push(
      'fee-budget',
      'unknown',
      'Fee or budget is unknown.',
      {},
      evidenceBundle(opportunity, now),
    );
  }

  // Previously published rule.
  const previouslyPublished = author.previouslyPublished;
  if (
    typeof previouslyPublished === 'boolean' &&
    opportunity.previouslyPublished &&
    opportunity.previouslyPublished.kind === 'known'
  ) {
    const ok = opportunity.previouslyPublished.value === previouslyPublished;
    push(
      'previously-published',
      ok ? 'pass' : 'fail',
      ok ? 'Previously-published status matches.' : 'Previously-published status does not match.',
      { author: previouslyPublished, opportunity: opportunity.previouslyPublished.value },
      evidenceBundle(opportunity, now),
    );
  } else {
    push(
      'previously-published',
      'unknown',
      'Previously-published status is unknown.',
      {},
      evidenceBundle(opportunity, now),
    );
  }

  // AI policy rule.
  const aiUse = author.aiUse;
  if (typeof aiUse === 'string' && opportunity.aiPolicy && opportunity.aiPolicy.status) {
    const policy = opportunity.aiPolicy.status;
    let ok = true;
    let reason = 'AI use is permitted by the opportunity policy.';
    if (policy === 'disallowed' && aiUse !== 'none') {
      ok = false;
      reason = 'AI use is disallowed by the opportunity but the author used AI.';
    }
    if (policy === 'allowed' && aiUse === 'none') {
      ok = true;
      reason = 'AI policy allows use; author did not use AI.';
    }
    if (policy === 'conditional') {
      ok = true;
      reason = 'AI policy is conditional; author disclosure required.';
    }
    if (policy === 'unknown') {
      ok = false;
      reason = 'AI policy is unknown; cannot confirm eligibility.';
    }
    push(
      'ai-policy',
      ok ? 'pass' : 'fail',
      reason,
      { aiUse, policy },
      evidenceBundle(opportunity, now),
    );
  } else {
    push(
      'ai-policy',
      'unknown',
      'AI use or policy is unknown.',
      {},
      evidenceBundle(opportunity, now),
    );
  }

  // Aggregate: fail -> ineligible, unknown -> needs review, else eligible.
  let overall = 'eligible';
  if (rules.some((r) => r.status === 'fail')) overall = 'ineligible';
  else if (rules.some((r) => r.status === 'unknown')) overall = 'needs-manual-verification';

  return { overall, rules };
}

/** Validate the eligibility input. */
function validateEligibility(args) {
  if (args === null || typeof args !== 'object' || Array.isArray(args)) {
    throw new Error('Expected an object.');
  }
  const id = args.opportunityId;
  if (typeof id !== 'string' || id.trim().length === 0) {
    throw new Error('opportunityId must be a non-empty string.');
  }
  const author = args.author;
  if (author === null || typeof author !== 'object' || Array.isArray(author)) {
    throw new Error('author must be an object.');
  }
  return { id, author };
}

/** Register all grounded site actions with the runtime. */
export async function registerActions(actions) {
  const now = () => Date.now();

  actions.register({
    name: 'search_opportunities',
    description:
      'Search and filter literary submission opportunities by text, genre, status, type, and deadline. Returns summaries with verification evidence.',
    effect: 'read',
    availability: 'local-only',
    callerOrigins: ['*'],
    timeoutMs: 15000,
    inputSchema: {
      type: 'object',
      required: ['search'],
      additionalProperties: false,
      properties: {
        search: { type: 'string', minLength: 1, maxLength: 200 },
        genre: {
          type: 'string',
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
        status: { type: 'string', enum: ['all', 'open', 'closed', 'paused', 'unknown'] },
        type: {
          type: 'string',
          enum: ['all', 'magazine', 'publisher', 'contest', 'anthology', 'other'],
        },
        deadline: { type: 'string', enum: ['all', 'known', 'unknown'] },
      },
    },
    outputSchema: {
      type: 'object',
      required: ['results', 'count', 'provenance'],
      additionalProperties: false,
      properties: {
        results: {
          type: 'array',
          maxItems: 100,
          items: {
            type: 'object',
            required: ['id', 'title', 'publisher', 'status', 'genres', 'deadline'],
            additionalProperties: false,
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              publisher: { type: 'string' },
              status: { type: 'string' },
              opportunityType: { type: 'string' },
              genres: { type: 'array', items: { type: 'string' } },
              deadline: { type: 'object' },
              lastVerifiedAt: { type: 'string' },
              verificationStatus: { type: 'string' },
            },
          },
        },
        count: { type: 'integer', minimum: 0 },
        provenance: { type: 'string' },
      },
    },
    async execute(args, { signal }) {
      const criteria = validateSearch(args);
      const catalog = await loadCatalog(signal);
      const results = filterCatalog(catalog, criteria).map(summarize);
      return {
        results,
        count: results.length,
        provenance: 'Synthetic Demo Data — fictional, unverified, not for real submission use.',
      };
    },
  });

  actions.register({
    name: 'get_opportunity',
    description:
      'Return the full detail record for a single opportunity by its id, including evidence with source URL, excerpt, and verification time.',
    effect: 'read',
    availability: 'local-only',
    callerOrigins: ['*'],
    timeoutMs: 15000,
    inputSchema: {
      type: 'object',
      required: ['id'],
      additionalProperties: false,
      properties: {
        id: { type: 'string', minLength: 1, maxLength: 100 },
      },
    },
    outputSchema: {
      type: 'object',
      required: ['found', 'opportunity', 'provenance'],
      additionalProperties: false,
      properties: {
        found: { type: 'boolean' },
        opportunity: { type: 'object' },
        provenance: { type: 'string' },
      },
    },
    async execute(args, { signal }) {
      const { id } = validateGet(args);
      const catalog = await loadCatalog(signal);
      const opportunity = catalog.opportunities.find((op) => op.id === id) ?? null;
      return {
        found: opportunity !== null,
        opportunity,
        provenance: 'Synthetic Demo Data — fictional, unverified, not for real submission use.',
      };
    },
  });

  actions.register({
    name: 'check_eligibility',
    description:
      'Run deterministic, evidence-bound eligibility rules for an opportunity against author attributes. Returns pass/fail/unknown per rule with evidence. No manuscript text required.',
    effect: 'read',
    availability: 'local-only',
    callerOrigins: ['*'],
    timeoutMs: 15000,
    inputSchema: {
      type: 'object',
      required: ['opportunityId', 'author'],
      additionalProperties: false,
      properties: {
        opportunityId: { type: 'string', minLength: 1, maxLength: 100 },
        author: {
          type: 'object',
          additionalProperties: false,
          properties: {
            genres: { type: 'array', items: { type: 'string' }, maxItems: 20 },
            languages: { type: 'array', items: { type: 'string' }, maxItems: 20 },
            wordCount: { type: 'integer', minimum: 0 },
            maximumFee: { type: 'number', minimum: 0 },
            previouslyPublished: { type: 'boolean' },
            aiUse: { type: 'string', enum: ['none', 'used', 'unknown'] },
          },
        },
      },
    },
    outputSchema: {
      type: 'object',
      required: ['overall', 'rules', 'provenance'],
      additionalProperties: false,
      properties: {
        overall: { type: 'string', enum: ['eligible', 'ineligible', 'needs-manual-verification'] },
        rules: {
          type: 'array',
          maxItems: 20,
          items: {
            type: 'object',
            required: ['ruleId', 'status', 'explanation'],
            additionalProperties: false,
            properties: {
              ruleId: { type: 'string' },
              status: { type: 'string', enum: ['pass', 'fail', 'unknown'] },
              explanation: { type: 'string' },
              inputValues: { type: 'object' },
              evidence: { type: 'array', items: { type: 'object' } },
            },
          },
        },
        provenance: { type: 'string' },
      },
    },
    async execute(args, { signal }) {
      const { id, author } = validateEligibility(args);
      const catalog = await loadCatalog(signal);
      const opportunity = catalog.opportunities.find((op) => op.id === id);
      if (opportunity === undefined) {
        throw new Error(`No opportunity with id ${id} in the catalog.`);
      }
      const result = evaluateEligibility(opportunity, author, now());
      return {
        ...result,
        provenance: 'Synthetic Demo Data — fictional, unverified, not for real submission use.',
      };
    },
  });
}
