/**
 * Unit tests for the WaveHunter ↔ nsDeploy integration adapter.
 *
 * The real Engine is browser-only (fetch, location, workers), so these tests
 * exercise the adapter's boundary logic against a fake engine and the real
 * network-definition validator. They never instantiate the upstream runtime.
 */

import { expect, test, vi } from 'vitest';
import { loadDemoCatalog } from '../data/demoCatalog';
import type { Engine } from '/runtime/engine.js';
import {
  createEngineAndLoadTop,
  registerSiteActions,
  runTurn,
  validateAgentNetwork,
} from './nsdeploy-integration';

const catalogResult = loadDemoCatalog();
const catalog = catalogResult.ok ? catalogResult.value.opportunities : [];

// --- fakes ------------------------------------------------------------------

interface FakeEngine {
  readonly top: {
    readonly network: { readonly name: string; readonly findFrontMan: () => string };
  };
  readonly actions: { readonly register: ReturnType<typeof vi.fn> };
  readonly loadTop: () => unknown;
  readonly streamTurn: () => AsyncIterable<unknown>;
}

function fakeEngine(
  overrides: {
    loadTop?: () => unknown;
    streamTurn?: () => AsyncIterable<unknown>;
    top?: FakeEngine['top'];
  } = {},
): { readonly engine: FakeEngine; readonly actionsRegister: ReturnType<typeof vi.fn> } {
  const actionsRegister = vi.fn(
    (def: { readonly name?: string }) => `${def?.name ?? 'action'}#ref`,
  );
  const engine: FakeEngine = {
    top: overrides.top ?? {
      network: { name: 'wave_hunter', findFrontMan: () => 'wave_hunter_assistant' },
    },
    actions: { register: actionsRegister },
    loadTop:
      overrides.loadTop ??
      (() => ({
        network: { name: 'wave_hunter', findFrontMan: () => 'wave_hunter_assistant' },
      })),
    streamTurn: (overrides.streamTurn ??
      async function* () {
        yield {
          type: 'turn.completed',
          result: { text: 'mock answer', presentation: null, turnId: 't-1' },
        };
      }) as FakeEngine['streamTurn'],
    ...overrides,
  };
  return { engine, actionsRegister };
}

// --- validateAgentNetwork ---------------------------------------------------

test('validateAgentNetwork accepts a valid network', () => {
  const network = {
    metadata: { description: 'desc' },
    llm_config: { model_name: 'm' },
    max_steps: 5,
    tools: [
      {
        name: 'wave_hunter_assistant',
        function: {
          description: 'd',
          parameters: { type: 'object', properties: {}, additionalProperties: false },
        },
        instructions: 'i',
        tools: [],
      },
    ],
  };
  const result = validateAgentNetwork(network, 'wave_hunter_assistant');
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.errors?.map((e) => `${e.path}: ${e.message}`).join('; '));
});

test('validateAgentNetwork rejects a missing front agent', () => {
  const network = { tools: [{ name: 'other', function: { description: 'd' } }] };
  const result = validateAgentNetwork(network, 'wave_hunter_assistant');
  expect(result.ok).toBe(false);
  expect(result.errors?.some((e) => e.path === 'tools')).toBe(true);
});

// --- registerSiteActions ----------------------------------------------------

test('registerSiteActions registers both site actions and returns refs', () => {
  const { engine, actionsRegister } = fakeEngine();
  const result = registerSiteActions(engine as unknown as Engine, catalog);
  expect(result.names).toEqual(['search_opportunities', 'get_opportunity']);
  expect(result.refs).toHaveLength(2);
  expect(actionsRegister).toHaveBeenCalledTimes(2);
  const firstCall = actionsRegister.mock.calls[0];
  expect(firstCall).toBeDefined();
  const [scope] = firstCall!;
  expect(scope).toMatchObject({ network: 'wave_hunter' });
});

test('registerSiteActions handlers validate input and run over the catalog', () => {
  const { engine, actionsRegister } = fakeEngine();
  registerSiteActions(engine as unknown as Engine, catalog);

  const searchCall = actionsRegister.mock.calls.find(
    (call) => call[1]?.name === 'search_opportunities',
  );
  expect(searchCall).toBeTruthy();
  const [, , executeSearch] = searchCall!;

  const ok = executeSearch(
    { search: 'fiction', genre: 'all' },
    { requestId: 'r-1', signal: new AbortController().signal },
  );
  expect((ok as { readonly ok: boolean }).ok).toBe(true);

  const bad = executeSearch({}, { requestId: 'r-2', signal: new AbortController().signal });
  expect((bad as { readonly ok: boolean }).ok).toBe(false);

  const getCall = actionsRegister.mock.calls.find((call) => call[1]?.name === 'get_opportunity');
  expect(getCall).toBeTruthy();
  const [, , executeGet] = getCall!;

  const firstId = catalog[0]?.id;
  const found = executeGet(
    { id: firstId },
    { requestId: 'r-3', signal: new AbortController().signal },
  );
  expect((found as { readonly ok: boolean }).ok).toBe(true);

  const missing = executeGet(
    { id: 'nope' },
    { requestId: 'r-4', signal: new AbortController().signal },
  );
  const missingResult = missing as { readonly ok: boolean; readonly value: unknown };
  expect(missingResult.ok).toBe(true);
  expect(missingResult.value).toBeNull();

  const badId = executeGet({ id: 123 }, { requestId: 'r-5', signal: new AbortController().signal });
  expect((badId as { readonly ok: boolean }).ok).toBe(false);
});

// --- runTurn ----------------------------------------------------------------

test('runTurn returns the completed turn result', async () => {
  const { engine } = fakeEngine();
  const result = await runTurn(engine as unknown as Engine, 'Find fiction magazines.');
  expect(result.ok).toBe(true);
  expect(result.text).toBe('mock answer');
  expect(result.error).toBeUndefined();
});

test('runTurn rejects an empty request', async () => {
  const { engine } = fakeEngine();
  const result = await runTurn(engine as unknown as Engine, '');
  expect(result.ok).toBe(false);
  expect(result.error).toContain('non-empty');
});

test('runTurn reports engine errors', async () => {
  const { engine } = fakeEngine({
    streamTurn: () => {
      throw new Error('boom');
    },
  });
  const result = await runTurn(engine as unknown as Engine, 'x');
  expect(result.ok).toBe(false);
  expect(result.error).toContain('boom');
});

// --- createEngineAndLoadTop -------------------------------------------------

test('createEngineAndLoadTop maps a successful loadTop to a context', async () => {
  const fakeLoadTop = async () => ({
    network: { name: 'wave_hunter', findFrontMan: () => 'wave_hunter_assistant' },
    manifest: { brand: 'WaveHunter' },
  });
  const createEngine = () =>
    ({
      loadTop: fakeLoadTop,
      top: { network: { name: 'wave_hunter', findFrontMan: () => 'wave_hunter_assistant' } },
    }) as unknown as Engine;

  const result = await createEngineAndLoadTop('wave_hunter', createEngine);
  expect(result.ok).toBe(true);
  expect(result.ctx?.engine).toBeDefined();
  expect(result.ctx?.trace).toBeDefined();
  expect(result.ctx?.manifest).toEqual({ brand: 'WaveHunter' });
  expect(result.networkName).toBe('wave_hunter');
  expect(result.frontMan).toBe('wave_hunter_assistant');
  expect(result.errors).toBeUndefined();
});

test('createEngineAndLoadTop returns a structured error when loadTop throws', async () => {
  const createEngine = () =>
    ({
      loadTop: async () => {
        throw new Error('network down');
      },
    }) as unknown as Engine;

  const result = await createEngineAndLoadTop('wave_hunter', createEngine);
  expect(result.ok).toBe(false);
  expect(result.ctx).toBeUndefined();
  expect(result.errors?.length).toBeGreaterThan(0);
  expect(result.errors?.[0]).toContain('network down');
});
