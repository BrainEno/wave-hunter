/**
 * Thin adapter between WaveHunter (React) and the official nsDeploy browser runtime.
 *
 * The runtime is imported as-is from the repo-root `runtime/` directory (ADR-0004).
 * This file only orchestrates it: create an Engine, load this site's published
 * manifest + network, register WaveHunter-owned site actions over the demo catalog,
 * and run visitor turns. All LLM routing, consent gating, peer composition
 * (resolveRemote), BYOK isolation, and CRUSE rendering live inside the upstream
 * runtime — WaveHunter supplies no imitation behavior.
 *
 * Engine API surface used here:
 * - new Engine({ originUrl, trace, sandboxWorkerUrl })
 * - engine.loadTop() -> { manifest, network, validation }  (fetches
 *   /agent-manifest.json and the named network from the same origin, compiles,
 *   registers action sources)
 * - engine.runTurn(userText) / engine.streamTurn(userText)
 * - engine.actions.register({ base, network }, definition, execute)
 * - engine.onConsent / engine.onActionConfirm / engine.onLinkRequired (UI hooks set
 *   by the mounted nsDeploy UI, mountApp)
 *
 * Peer networks (e.g. the fictional Clearwater Press demo peer on a second origin)
 * are composed by the engine itself: when the assistant selects a remote tool, the
 * runtime asks onConsent BEFORE any contact, then fetches and runs the peer network
 * locally in the caller's tab with the caller's router. WaveHunter never receives
 * the peer's key and never overrides the caller's router (Profile 0.2 §4).
 */

import { Engine } from '/runtime/engine.js';
import { TraceBus } from '/runtime/trace.js';
import type { Engine as EngineClass } from '/runtime/engine.js';
import type { TraceBus as TraceBusClass } from '/runtime/trace.js';
import { validateAgentNetworkDefinition } from './agentNetwork';
import { validateGetInput, validateSearchInput } from './siteActions';
import type { Opportunity } from '../domain/opportunity';
import { GENRES, OPPORTUNITY_STATUSES, OPPORTUNITY_TYPES } from '../domain/opportunity';
import { findOpportunityById, searchOpportunities } from '../domain/catalog';
import { failure, success } from '../domain/validation';

export interface LoadTopResult {
  readonly ok: boolean;
  readonly manifest: unknown | undefined;
  readonly networkName: string;
  readonly frontMan: string | undefined;
  readonly validation: unknown | undefined;
  readonly errors: readonly string[] | undefined;
}

export interface RunTurnResult {
  readonly ok: boolean;
  readonly text: string | undefined;
  readonly presentation: unknown | undefined;
  readonly turnId: unknown | undefined;
  readonly error: string | undefined;
}

export interface EngineContext {
  readonly engine: EngineClass;
  readonly trace: TraceBusClass;
  readonly manifest: unknown;
}

interface ActionRunInput {
  readonly requestId: string;
  readonly signal: AbortSignal;
}

/** This site's origin, without a trailing slash. */
const SITE_BASE = (typeof location !== 'undefined' ? location.origin : '').replace(/\/$/, '');

/** Default network name published by this site's manifest. */
export const SITE_NETWORK = 'wave_hunter';

/** Sandbox worker URL served by the runtime dev middleware / build copy. */
const SANDBOX_WORKER_URL = '/runtime/sandbox-worker.js';

/**
 * Create an Engine bound to this site's origin and load the published manifest +
 * named network. Returns structured results; never throws on bad data.
 */
export async function createEngineAndLoadTop(
  networkName = SITE_NETWORK,
  createEngine?: (trace: TraceBus) => EngineClass,
): Promise<{
  readonly ok: boolean;
  readonly ctx: EngineContext | undefined;
  readonly networkName: string;
  readonly frontMan: string | undefined;
  readonly validation: unknown | undefined;
  readonly errors: readonly string[] | undefined;
}> {
  const trace = new TraceBus();
  const engine = createEngine
    ? createEngine(trace)
    : new Engine({
        originUrl: SITE_BASE,
        trace,
        sandboxWorkerUrl: SANDBOX_WORKER_URL,
      });

  let loadResult: unknown;
  try {
    loadResult = await engine.loadTop();
  } catch (err) {
    return {
      ok: false,
      ctx: undefined,
      networkName,
      frontMan: undefined,
      validation: undefined,
      errors: [`engine.loadTop() failed: ${err instanceof Error ? err.message : String(err)}`],
    };
  }

  const result = loadResult as {
    readonly manifest?: unknown;
    readonly network?: { readonly name?: string; readonly findFrontMan?: () => string };
    readonly validation?: unknown;
  };
  const frontMan = result.network?.findFrontMan?.();
  const ctx = { engine, trace, manifest: result.manifest } as EngineContext;
  return {
    ok: true,
    ctx,
    networkName: result.network?.name ?? networkName,
    frontMan: typeof frontMan === 'string' ? frontMan : undefined,
    validation: result.validation,
    errors: undefined,
  };
}

/**
 * Register WaveHunter-owned site actions (search_opportunities, get_opportunity)
 * with the engine's action registry, scoped to this origin + network.
 *
 * Handlers run over `catalog` and re-validate untrusted agent input. They are
 * exposed as CRUSE browser actions: the assistant proposes them as cruse-ui
 * action components and the visitor reviews/confirms before execution.
 */
export function registerSiteActions(
  engine: EngineClass,
  catalog: readonly Opportunity[],
): { readonly names: readonly string[]; readonly refs: readonly string[] } {
  const base = SITE_BASE;
  const network = engine.top?.network?.name ?? SITE_NETWORK;
  const scope = { base, network };

  const genreEnum = ['all', ...GENRES];
  const statusEnum = ['all', ...OPPORTUNITY_STATUSES];
  const typeEnum = ['all', ...OPPORTUNITY_TYPES];
  const deadlineEnum = ['all', 'known', 'unknown'] as const;

  const definitions: Array<{
    readonly name: string;
    readonly definition: {
      readonly name: string;
      readonly description: string;
      readonly inputSchema: unknown;
      readonly outputSchema?: unknown;
      readonly effect: 'read' | 'write' | 'irreversible';
      readonly availability: 'local-only';
      readonly timeoutMs: number;
    };
    readonly execute: (args: unknown, input: ActionRunInput) => unknown;
  }> = [
    {
      name: 'search_opportunities',
      definition: {
        name: 'search_opportunities',
        description:
          'Search and filter the WaveHunter catalog of literary submission opportunities by text, genre, status, type, and deadline.',
        inputSchema: {
          type: 'object',
          required: ['search'],
          additionalProperties: false,
          properties: {
            search: {
              type: 'string',
              title: 'Search',
              description: 'Free-text search across title, publisher, and genres.',
            },
            genre: {
              type: 'string',
              enum: genreEnum,
              title: 'Genre',
              description: 'Filter by genre (all = no filter).',
            },
            status: {
              type: 'string',
              enum: statusEnum,
              title: 'Status',
              description: 'Filter by submission status.',
            },
            type: {
              type: 'string',
              enum: typeEnum,
              title: 'Type',
              description: 'Filter by opportunity type.',
            },
            deadline: {
              type: 'string',
              enum: deadlineEnum,
              title: 'Deadline',
              description: 'Filter by whether a deadline is known.',
            },
          },
        },
        effect: 'read',
        availability: 'local-only',
        timeoutMs: 30000,
      },
      execute: (args) => {
        const parsed = validateSearchInput(args);
        if (!parsed.ok) return failure(parsed.errors);
        return success(searchOpportunities(catalog, parsed.value));
      },
    },
    {
      name: 'get_opportunity',
      definition: {
        name: 'get_opportunity',
        description:
          'Return the full detail record for one literary submission opportunity by its id.',
        inputSchema: {
          type: 'object',
          required: ['id'],
          additionalProperties: false,
          properties: { id: { type: 'string', title: 'Opportunity id' } },
        },
        effect: 'read',
        availability: 'local-only',
        timeoutMs: 30000,
      },
      execute: (args) => {
        const parsed = validateGetInput(args);
        if (!parsed.ok) return failure(parsed.errors);
        const found = findOpportunityById(catalog, parsed.value.id);
        return success(found ?? null);
      },
    },
  ];

  const refs: string[] = [];
  for (const d of definitions) {
    const ref = engine.actions.register(scope, d.definition, d.execute);
    refs.push(ref);
  }

  return { names: definitions.map((d) => d.name), refs };
}

/**
 * Run one visitor turn through the loaded engine and return a structured result.
 */
export async function runTurn(engine: EngineClass, request: string): Promise<RunTurnResult> {
  if (typeof request !== 'string' || request.trim().length === 0) {
    return {
      ok: false,
      text: undefined,
      presentation: undefined,
      turnId: undefined,
      error: 'Request must be a non-empty string.',
    };
  }

  try {
    const stream = engine.streamTurn(request);
    let result: unknown = null;
    for await (const event of stream) {
      if (event?.type === 'turn.completed') result = event?.result;
    }
    if (!result) throw new Error('The agent turn ended without a result.');
    const r = result as {
      readonly text?: string;
      readonly presentation?: unknown;
      readonly turnId?: unknown;
    };
    return {
      ok: true,
      text: r.text,
      presentation: r.presentation,
      turnId: r.turnId,
      error: undefined,
    };
  } catch (err) {
    return {
      ok: false,
      text: undefined,
      presentation: undefined,
      turnId: undefined,
      error: `engine streamTurn failed: ${err instanceof Error ? err.message : String(err)}`,
    };
  }
}

/**
 * Validate a WaveHunter-owned agent network definition at the boundary.
 */
export function validateAgentNetwork(
  network: unknown,
  frontMan: string,
): {
  readonly ok: boolean;
  readonly errors?: readonly { readonly path: string; readonly message: string }[];
  readonly value?: unknown;
} {
  return validateAgentNetworkDefinition(network, frontMan);
}
