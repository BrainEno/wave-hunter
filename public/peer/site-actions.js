// LitIndex Peer — cross-origin peer site action module.
//
// This is a fictional demo peer deployed on a second HTTPS origin. It provides
// ONE grounded capability: cross-referencing the LitIndex index. The action is
// `read`-only, local-only, and returns evidence bundles. All data is synthetic.
//
// The module exports the same `registerActions(actions)` contract the nsDeploy
// runtime expects from `manifest.actions.module`.

/** @typedef {{
 *   name: string; description: string; inputSchema: object; outputSchema?: object;
 *   effect: "read" | "write" | "irreversible"; availability: string;
 *   callerOrigins: string[]; timeoutMs: number;
 *   execute: (input: unknown, ctx: { origin: string; trace?: object }) => Promise<unknown>;
 * }} ActionDefinition */

const PROVENANCE = 'Synthetic Demo Data — fictional, unverified, not for real submission use.';

/** @type {Record<string, object>} */
const INDEX = {
  'lit-idx-001': {
    id: 'lit-idx-001',
    title: 'Harborlight Quarterly Cross-Reference',
    genre: 'fiction',
    publisher: 'Harborlight Quarterly (synthetic peer entry)',
    deadline: 'unknown',
    sourceUrl: 'https://harborlight.example.test/submissions',
    retrievedAt: '2026-12-17T00:00:00Z',
    verificationMethod: 'peer-provided-static-index',
  },
  'lit-idx-002': {
    id: 'lit-idx-002',
    title: 'Quillline Poetry Index Entry',
    genre: 'poetry',
    publisher: 'Quillline Press (synthetic peer entry)',
    deadline: 'unknown',
    sourceUrl: 'https://quillline.example.test/index',
    retrievedAt: '2026-12-17T00:00:00Z',
    verificationMethod: 'peer-provided-static-index',
  },
};

/** @param {unknown} value @param {string} field */
function isNonEmptyString(value, field) {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * @param {unknown} input
 * @returns {{ ok: true; query: string } | { ok: false; errors: string[] }}
 */
function validateLookup(input) {
  const errors = [];
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, errors: ['Input must be an object.'] };
  }
  const { query } = /** @type {Record<string, unknown>} */ (input);
  if (!isNonEmptyString(query, 'query')) {
    errors.push('`query` must be a non-empty string.');
  }
  return errors.length === 0
    ? { ok: true, query: /** @type {string} */ (query) }
    : { ok: false, errors };
}

/**
 * Register the LitIndex Peer actions with the runtime.
 * @param {Record<string, (def: ActionDefinition) => void>} actions
 */
export function registerActions(actions) {
  /** @type {ActionDefinition} */
  const litIndexLookup = {
    name: 'lit_index_lookup',
    description:
      'Cross-reference the LitIndex Peer literary index. Returns matching records with source evidence. Read-only, local to the peer.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'The cross-reference query (genre, publisher, or keyword).',
        },
      },
      required: ['query'],
      additionalProperties: false,
    },
    outputSchema: {
      type: 'object',
      properties: {
        records: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              title: { type: 'string' },
              genre: { type: 'string' },
              publisher: { type: 'string' },
              deadline: { type: 'string' },
              sourceUrl: { type: 'string' },
              retrievedAt: { type: 'string' },
              verificationMethod: { type: 'string' },
            },
            required: [
              'id',
              'title',
              'genre',
              'publisher',
              'deadline',
              'sourceUrl',
              'retrievedAt',
              'verificationMethod',
            ],
            additionalProperties: false,
          },
        },
        provenance: { type: 'string' },
      },
      required: ['records', 'provenance'],
      additionalProperties: false,
    },
    effect: 'read',
    availability: 'local-only',
    callerOrigins: ['*'],
    timeoutMs: 15000,
    execute: async (input) => {
      const parsed = validateLookup(input);
      if (!parsed.ok) {
        return {
          error: { type: 'invalid_input', message: parsed.errors.join(' ') },
          provenance: PROVENANCE,
        };
      }
      const q = parsed.query.trim().toLowerCase();
      const records = Object.values(INDEX)
        .filter((/** @type {object} */ r) => {
          /** @type {string} */ const haystack = [r.title, r.genre, r.publisher]
            .join(' ')
            .toLowerCase();
          return haystack.includes(q);
        })
        .map((/** @type {object} */ r) => ({ ...r }));
      return { records, provenance: PROVENANCE };
    },
  };

  actions.lit_index_lookup = litIndexLookup;
}
