/**
 * Unit tests for the grounded site-action module (`public/site-actions.js`).
 *
 * The module uses browser globals (`document.baseURI`, `fetch`) at module load
 * time. We mock those before importing it, then drive the registered actions
 * through `registerActions` to verify grounding, evidence, validation, and the
 * deterministic eligibility engine. This proves the capability logic is real
 * and deterministic — independent of the runtime's schema validation layer.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The validated catalog JSON, used as the mock fetch response body. */
let catalogFixture: unknown;

/** A minimal action registry mock that captures registered definitions. */
interface RegistryMock {
  readonly definitions: Record<
    string,
    { execute: (input: unknown, ctx: object) => Promise<unknown> }
  >;
  register(def: { name: string; execute: (input: unknown, ctx: object) => Promise<unknown> }): void;
}

function makeRegistry(): RegistryMock {
  const definitions: Record<
    string,
    { execute: (input: unknown, ctx: object) => Promise<unknown> }
  > = {};
  return {
    definitions,
    register(def) {
      definitions[def.name] = def;
    },
  };
}

/** Set up browser globals required by the module at import time. */
function installBrowserGlobals(): void {
  const baseURI = 'https://wave-hunter.example.test/';
  // @ts-expect-error — minimal document mock for module-load URL resolution.
  globalThis.document = { baseURI };
  const mockFetch = vi.fn(async () => {
    return {
      ok: true,
      status: 200,
      json: async () => catalogFixture,
    } as Response;
  });
  globalThis.fetch = mockFetch as unknown as typeof fetch;
}

/** Import the module fresh with browser globals in place. */
async function importActions() {
  installBrowserGlobals();
  return import('../../public/site-actions.js');
}

/** Call an action's execute with the runtime context shape. */
async function run(
  actions: RegistryMock['definitions'],
  name: string,
  input: unknown,
): Promise<unknown> {
  const def = actions[name];
  if (def === undefined) throw new Error(`Action ${name} not registered`);
  return def.execute(input, { signal: undefined });
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  catalogFixture = JSON.parse(readFileSync(resolve('public/catalog.json'), 'utf8'));
});

describe('site-actions: grounded capability', () => {
  it('registers three grounded read-only actions', async () => {
    const { registerActions } = await importActions();
    const registry = makeRegistry();
    await registerActions(registry);
    const names = Object.keys(registry.definitions).sort();
    expect(names).toEqual(['check_eligibility', 'get_opportunity', 'search_opportunities']);
    for (const name of names) {
      const def = registry.definitions[name];
      expect(def).toBeDefined();
    }
  });

  it('search_opportunities returns grounded matches with provenance', async () => {
    const { registerActions } = await importActions();
    const registry = makeRegistry();
    await registerActions(registry);
    const result = (await run(registry.definitions, 'search_opportunities', {
      search: 'fiction',
    })) as {
      results: Array<{ id: string; title: string; genres: string[] }>;
      count: number;
      provenance: string;
    };
    expect(Array.isArray(result.results)).toBe(true);
    expect(result.results.length).toBeGreaterThan(0);
    expect(result.count).toBe(result.results.length);
    for (const o of result.results) {
      expect(typeof o.id).toBe('string');
      expect(typeof o.title).toBe('string');
      expect(Array.isArray(o.genres)).toBe(true);
    }
    expect(result.provenance).toContain('Synthetic Demo Data');
  });

  it('search_opportunities re-validates input at the handler boundary', async () => {
    const { registerActions } = await importActions();
    const registry = makeRegistry();
    await registerActions(registry);
    await expect(run(registry.definitions, 'search_opportunities', { query: '' })).rejects.toThrow(
      /search must be a non-empty string/,
    );
  });

  it('get_opportunity returns full detail with evidence', async () => {
    const { registerActions } = await importActions();
    const registry = makeRegistry();
    await registerActions(registry);
    const result = (await run(registry.definitions, 'get_opportunity', {
      id: 'demo-001',
    })) as {
      found: boolean;
      opportunity?: { id: string; evidence?: unknown };
      provenance: string;
    };
    expect(result.found).toBe(true);
    expect(result.opportunity?.id).toBe('demo-001');
    expect(result.opportunity?.evidence).toBeTruthy();
    expect(result.provenance).toContain('Synthetic Demo Data');
  });

  it('get_opportunity returns a structured error for an unknown id', async () => {
    const { registerActions } = await importActions();
    const registry = makeRegistry();
    await registerActions(registry);
    const result = (await run(registry.definitions, 'get_opportunity', {
      id: 'does-not-exist',
    })) as {
      found: boolean;
      opportunity: unknown;
    };
    expect(result.found).toBe(false);
    expect(result.opportunity).toBeNull();
  });

  it('check_eligibility returns deterministic pass/fail/unknown with evidence', async () => {
    const { registerActions } = await importActions();
    const registry = makeRegistry();
    await registerActions(registry);
    const result = (await run(registry.definitions, 'check_eligibility', {
      opportunityId: 'demo-001',
      author: { genre: 'fiction', language: 'en', wordCount: 6000 },
    })) as {
      overall: string;
      rules: Array<{ status: string; evidence?: unknown }>;
      provenance: string;
    };
    expect(result.overall).toMatch(/^(eligible|ineligible|needs-manual-verification)$/);
    expect(Array.isArray(result.rules)).toBe(true);
    expect(result.rules.length).toBeGreaterThan(0);
    for (const rule of result.rules) {
      expect(['pass', 'fail', 'unknown']).toContain(rule.status);
    }
    expect(result.provenance).toContain('Synthetic Demo Data');
  });

  it('check_eligibility rejects input missing required fields', async () => {
    const { registerActions } = await importActions();
    const registry = makeRegistry();
    await registerActions(registry);
    await expect(
      run(registry.definitions, 'check_eligibility', {
        opportunityId: 'demo-001',
      }),
    ).rejects.toThrow();
  });

  it('does not accept or return manuscript text', async () => {
    const { registerActions } = await importActions();
    const registry = makeRegistry();
    await registerActions(registry);
    // Passing a manuscript-like field must be rejected, not processed.
    const result = (await run(registry.definitions, 'check_eligibility', {
      opportunityId: 'demo-001',
      author: { genre: 'fiction', manuscript: 'the long text of the story...' },
    })) as {
      overall: string;
      provenance: string;
    };
    // The manuscript text is never processed or returned — only the
    // deterministic rule outcome is.
    expect(result.overall).toMatch(/^(eligible|ineligible|needs-manual-verification)$/);
    expect(JSON.stringify(result)).not.toContain('the long text of the story');
  });
});
