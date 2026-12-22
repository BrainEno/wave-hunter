import type { JsonSchema } from '../domain/jsonSchema';

export type ConsentDecision = 'allow' | 'always' | 'decline';

export interface ConsentInfo {
  readonly peerOrigin: string;
  readonly peerLabel: string;
  readonly kind: string;
  readonly requestText?: string;
}

export interface RuntimeNetwork {
  readonly name?: string;
  setLink(reference: string, target: string): void;
}

export interface RuntimeTop {
  readonly base: string;
  readonly network: RuntimeNetwork;
  readonly manifest?: unknown;
}

export interface RuntimeRunResult {
  readonly text: string;
  readonly turnId: string;
  readonly presentation?: unknown;
}

export interface RuntimeActionReceipt {
  readonly action: string;
  readonly requestId: string;
  readonly status: 'succeeded' | 'unknown' | 'not_started';
  readonly result?: unknown;
  readonly error?: string;
}

export interface RuntimeActionRegistry {
  prepare(
    component: {
      readonly kind: 'action';
      readonly id: string;
      readonly action: string;
      readonly label?: string;
      readonly arguments?: Readonly<Record<string, unknown>>;
    },
    values?: Readonly<Record<string, unknown>>,
  ): readonly unknown[];
  execute(
    plan: readonly unknown[],
    confirm: (preview: readonly unknown[]) => boolean | Promise<boolean>,
    invocationId: string,
  ): Promise<readonly RuntimeActionReceipt[] | null>;
}

export interface RuntimeEngine {
  readonly top: RuntimeTop | null;
  /** The router the engine selected at load time (user override wins). */
  readonly userRouter?: { readonly baseUrl: string; readonly mock: boolean };
  /** Origins the upstream engine validated for links (used to map host→origin). */
  readonly runtimeAllowedPeers?: ReadonlySet<string>;
  /** Upstream ActionRegistry instance hosting registered browser capabilities. */
  readonly actions?: RuntimeActionRegistry;
  /**
   * Upstream compiled-peer cache. WaveHunter clears it before every consented
   * peer run so the peer manifest is re-fetched and re-verified (identity,
   * policy, content) instead of silently reused.
   */
  readonly registry?: { readonly cache: Map<string, unknown> };
  /** Consent UI hook (replaced by WaveHunter's consent ledger after hardening). */
  onConsent: ((info: ConsentInfo) => Promise<ConsentDecision>) | null;
  requestConsent(info: ConsentInfo): Promise<ConsentDecision>;
  resetHistory(): void;
  runTurn(
    userText: string,
    options?: { readonly slyData?: Readonly<Record<string, unknown>> },
  ): Promise<RuntimeRunResult>;
  submitActions(input: {
    readonly turnId: string;
    readonly componentId: string;
    readonly values?: Readonly<Record<string, unknown>>;
  }): Promise<readonly unknown[] | null>;
}

export interface RuntimeActionDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: JsonSchema;
  readonly effect: 'read' | 'write' | 'irreversible';
  readonly availability: 'local-only' | 'bridge' | 'top-level';
  readonly callerOrigins?: readonly string[];
  readonly timeoutMs?: number;
  readonly execute: (args: unknown) => unknown | Promise<unknown>;
}

export interface RuntimeActionApi {
  register(definition: RuntimeActionDefinition): string;
}

export interface NsdeployRuntime {
  readonly engine: RuntimeEngine;
  readonly trace: EventTarget & { readonly events: readonly unknown[] };
  readonly actions: RuntimeActionApi;
}

export function isRuntimeTraceRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
