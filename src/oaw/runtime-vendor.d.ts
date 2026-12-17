/**
 * Type declarations for the vendored nsDeploy runtime pure functions that the
 * security-boundary regression tests import directly.
 *
 * The vendored runtime (`public/runtime/`) is third-party, Apache-2.0 code kept
 * out of the strict-TS pipeline (see `public/runtime/README.md`). These
 * declarations describe the exact pure-function surface the tests rely on, so
 * the tests stay strictly typed without importing the runtime as TS. They do
 * NOT modify or re-type the runtime itself.
 */

declare module '*/public/runtime/engine.js' {
  export interface RouterSelection {
    readonly baseUrl: string;
    readonly mock: boolean;
    readonly upgradedToByok: boolean;
  }

  /** Select the active LLM router for a network from the manifest. */
  export function selectTopRouter(
    manifest:
      { llm_router?: { base_url?: string; mock?: boolean; byok_router?: string } } | undefined,
    routerOverride: string | undefined,
    byokKey: string | undefined,
    modelOverride: string,
  ): RouterSelection;

  /** Select the router a peer inherits from the caller (no BYOK leak). */
  export function selectPeerRouter(
    callerRouter:
      | {
          baseUrl?: string;
          mock?: boolean;
          upgradedToByok?: boolean;
        }
      | undefined,
  ): RouterSelection;

  /** Check whether a peer target is permitted by the manifest peer policy. */
  export function manifestAllowsPeer(
    target: string,
    manifest:
      | {
          peer_policy?: { mode?: string; deny_origins?: readonly string[] };
          allowed_peers?: readonly string[];
        }
      | undefined,
    runtimeAllowedPeers?: Set<string>,
  ): boolean;
}

declare module '*/public/runtime/kernel.js' {
  /** Redact sly_data values (keep keys, drop values) at a trust boundary. */
  export function redactSlyData(slyData: Record<string, unknown>): Record<string, string>;

  /** Filter sly_data to the keys an `allow` block permits to cross. */
  export function filterSlyData(
    slyData: Record<string, unknown>,
    allowedKeys: readonly string[] | undefined,
  ): Record<string, unknown>;

  /** Read the downstream sly_data allow-list from an agent spec. */
  export function allowedDownstreamSly(
    agentSpec: { allow?: { to_downstream?: { sly_data?: readonly string[] } } } | undefined,
  ): readonly string[] | null;

  /** Read the upstream sly_data allow-list from an agent spec. */
  export function allowedUpstreamSly(
    agentSpec: { allow?: { to_upstream?: { sly_data?: readonly string[] } } } | undefined,
  ): readonly string[] | null;
}

declare module '*/public/runtime/model.js' {
  /** Fail-closed: require a real model name on a non-mock router. */
  export function assertModelForRouter(model: string, mock: boolean, routerHost: string): void;
}

declare module '*/public/site-actions.js' {
  /** A registered site-action definition (subset used by tests). */
  export interface SiteActionDefinition {
    readonly name: string;
    readonly effect: 'read' | 'write' | 'irreversible';
    readonly availability: string;
    execute: (input: unknown) => Promise<unknown>;
  }

  /**
   * Register the grounded site actions with the runtime. The runtime passes
   * an object with a `register(def)` method (the ActionRegistry surface).
   */
  export function registerActions(actions: { register(def: SiteActionDefinition): void }): void;
}
