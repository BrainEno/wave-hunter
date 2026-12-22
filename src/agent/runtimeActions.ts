import type { Opportunity, OpportunityCatalog } from '../domain/opportunity';
import { failure, success, type ValidationResult } from '../domain/validation';
import type { EligibilityEvidence } from '../eligibility/engine';
import type { SchedulerEvidence } from '../scheduler/scheduler';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import { buildRealCheckableEntries } from '../data/realCatalog';
import { CORE_ACTIONS, type CoreActionContext } from './coreActions';
import { SITE_ACTIONS } from './siteActions';
import type {
  NsdeployRuntime,
  RuntimeActionDefinition,
  RuntimeActionReceipt,
} from './runtimeContract';

export interface MutableCoreActionStore {
  readonly context: CoreActionContext;
  registerValidatedPeerOpportunity: (
    opportunity: Opportunity,
    eligibilityEvidence: readonly EligibilityEvidence[],
    schedulerEvidence?: readonly SchedulerEvidence[],
  ) => void;
}

export interface ExecutedCoreActionResult<TOutput> {
  readonly receipt: RuntimeActionReceipt;
  readonly output: TOutput;
}

/**
 * Create a runtime-backed deterministic context seeded from the validated demo
 * catalog and fictional publisher-node fixtures. Supports adding schema-validated
 * peer opportunities fetched after explicit user consent so `check_eligibility`
 * and `plan_submission_schedule` can run deterministically on remote guidelines too.
 */
export function createRuntimeCoreActionStore(
  catalog: OpportunityCatalog,
  realCatalog?: OpportunityCatalog,
): MutableCoreActionStore {
  const realEntries =
    realCatalog !== undefined ? buildRealCheckableEntries(realCatalog.opportunities) : [];
  const demoEntries = buildDemoCheckableEntries(catalog.opportunities);
  const opportunities: Opportunity[] = [];
  const seenIds = new Set<string>();
  const eligibilityEvidenceByOpportunity = new Map<string, readonly EligibilityEvidence[]>();
  const schedulerEvidence: SchedulerEvidence[] = [];

  for (const entry of [...realEntries, ...demoEntries]) {
    if (!seenIds.has(entry.opportunity.id)) {
      seenIds.add(entry.opportunity.id);
      opportunities.push(entry.opportunity);
    }
    eligibilityEvidenceByOpportunity.set(entry.opportunity.id, entry.eligibilityEvidence);
    schedulerEvidence.push(...entry.schedulerEvidence);
  }

  return {
    context: {
      opportunities,
      eligibilityEvidenceByOpportunity,
      schedulerEvidence,
    },
    registerValidatedPeerOpportunity: (
      opportunity,
      eligibilityEvidence,
      peerSchedulerEvidence = [],
    ) => {
      const existingIndex = opportunities.findIndex((item) => item.id === opportunity.id);
      if (existingIndex >= 0) {
        opportunities[existingIndex] = opportunity;
      } else {
        opportunities.push(opportunity);
      }
      eligibilityEvidenceByOpportunity.set(opportunity.id, eligibilityEvidence);
      for (let i = schedulerEvidence.length - 1; i >= 0; i -= 1) {
        if (schedulerEvidence[i]?.opportunityId === opportunity.id) {
          schedulerEvidence.splice(i, 1);
        }
      }
      schedulerEvidence.push(...peerSchedulerEvidence);
    },
  };
}

/**
 * Resolve the full registered action reference (`<base>/<network>#<name>`) for
 * a WaveHunter runtime action.
 */
export function findRegisteredActionRef(
  registeredRefs: readonly string[],
  actionName: string,
): string | undefined {
  const suffix = `#${actionName}`;
  return registeredRefs.find((ref) => ref.endsWith(suffix));
}

function isValidationResultObject(
  value: unknown,
): value is
  | { readonly ok: true; readonly value: unknown }
  | { readonly ok: false; readonly errors: readonly { path: string; message: string }[] } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  if (record['ok'] === true) return 'value' in record;
  if (record['ok'] === false) return Array.isArray(record['errors']);
  return false;
}

/**
 * Execute a registered deterministic WaveHunter core action through the official
 * nsDeploy `ActionRegistry` (`prepare` + `execute`), enforcing the registered
 * JSON Schema contract and returning the official action receipt.
 */
export async function executeRegisteredCoreAction<TOutput>(
  runtime: NsdeployRuntime,
  registeredRefs: readonly string[],
  actionName: 'check_eligibility' | 'plan_submission_schedule',
  args: Readonly<Record<string, unknown>>,
  invocationId: string,
): Promise<ValidationResult<ExecutedCoreActionResult<TOutput>>> {
  const actionRef = findRegisteredActionRef(registeredRefs, actionName);
  if (actionRef === undefined) {
    return failure([
      { path: 'action', message: `Registered runtime action "${actionName}" was not found.` },
    ]);
  }
  const registry = runtime.engine.actions;
  if (registry === undefined) {
    return failure([
      {
        path: 'action',
        message: `Runtime ActionRegistry is unavailable; cannot execute "${actionName}".`,
      },
    ]);
  }
  try {
    const plan = registry.prepare(
      {
        kind: 'action',
        id: invocationId,
        action: actionRef,
        arguments: args,
      },
      {},
    );
    const receipts = await registry.execute(plan, () => true, invocationId);
    if (receipts === null || receipts.length === 0) {
      return failure([
        {
          path: 'action',
          message: `Registered action "${actionName}" was declined or returned no receipt.`,
        },
      ]);
    }
    const receipt = receipts[0];
    if (receipt === undefined || receipt.status !== 'succeeded') {
      return failure([
        {
          path: 'action',
          message: `Registered action "${actionName}" did not succeed (status: ${receipt?.status ?? 'missing'}${
            receipt?.error !== undefined ? `, error: ${receipt.error}` : ''
          }).`,
        },
      ]);
    }
    if (!isValidationResultObject(receipt.result)) {
      return failure([
        {
          path: 'action.result',
          message: `Registered action "${actionName}" returned an unexpected non-ValidationResult payload.`,
        },
      ]);
    }
    if (!receipt.result.ok) {
      return {
        ok: false,
        errors: receipt.result.errors.map((err) => ({
          path: err.path,
          message: err.message,
        })),
      };
    }
    return success({
      receipt,
      output: receipt.result.value as TOutput,
    });
  } catch (error: unknown) {
    return failure([
      {
        path: 'action',
        message:
          error instanceof Error
            ? error.message
            : `Registered action "${actionName}" failed closed.`,
      },
    ]);
  }
}

/**
 * Register all WaveHunter-owned read-only actions with the official nsDeploy
 * runtime:
 * - Catalog discovery actions (`search_opportunities`, `get_opportunity`)
 * - Deterministic capability adapters (`check_eligibility`, `plan_submission_schedule`)
 */
export function registerWaveHunterActions(
  runtime: NsdeployRuntime,
  catalog: OpportunityCatalog,
  store?: MutableCoreActionStore,
  realCatalog?: OpportunityCatalog,
): readonly string[] {
  const activeStore = store ?? createRuntimeCoreActionStore(catalog, realCatalog);
  const discoveryOpportunities =
    realCatalog !== undefined
      ? [...realCatalog.opportunities, ...catalog.opportunities]
      : catalog.opportunities;
  const registered: string[] = [];

  for (const action of SITE_ACTIONS) {
    const definition: RuntimeActionDefinition = {
      name: action.name,
      description: action.description,
      inputSchema: action.inputSchema,
      effect: action.effect,
      availability: 'local-only',
      timeoutMs: 10_000,
      execute: (input) => action.handler(input, discoveryOpportunities),
    };
    registered.push(runtime.actions.register(definition));
  }

  for (const action of CORE_ACTIONS) {
    const definition: RuntimeActionDefinition = {
      name: action.name,
      description: action.description,
      inputSchema: action.inputSchema,
      effect: action.effect,
      availability: 'local-only',
      timeoutMs: 10_000,
      execute: (input) => action.handler(input, activeStore.context),
    };
    registered.push(runtime.actions.register(definition));
  }

  return registered;
}
