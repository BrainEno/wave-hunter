import type { Opportunity, OpportunityCatalog } from '../domain/opportunity';
import type { EligibilityEvidence } from '../eligibility/engine';
import type { SchedulerEvidence } from '../scheduler/scheduler';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import { CORE_ACTIONS, type CoreActionContext } from './coreActions';
import { SITE_ACTIONS } from './siteActions';
import type { NsdeployRuntime, RuntimeActionDefinition } from './runtimeContract';

export interface MutableCoreActionStore {
  readonly context: CoreActionContext;
  registerValidatedPeerOpportunity: (
    opportunity: Opportunity,
    eligibilityEvidence: readonly EligibilityEvidence[],
  ) => void;
}

/**
 * Create a runtime-backed deterministic context seeded from the validated demo
 * catalog and fictional publisher-node fixtures. Supports adding schema-validated
 * peer opportunities fetched after explicit user consent so `check_eligibility`
 * can run deterministically on remote guidelines too.
 */
export function createRuntimeCoreActionStore(catalog: OpportunityCatalog): MutableCoreActionStore {
  const entries = buildDemoCheckableEntries(catalog.opportunities);
  const opportunities: Opportunity[] = [];
  const seenIds = new Set<string>();
  const eligibilityEvidenceByOpportunity = new Map<string, readonly EligibilityEvidence[]>();
  const schedulerEvidence: SchedulerEvidence[] = [];

  for (const entry of entries) {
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
    registerValidatedPeerOpportunity: (opportunity, eligibilityEvidence) => {
      const existingIndex = opportunities.findIndex((item) => item.id === opportunity.id);
      if (existingIndex >= 0) {
        opportunities[existingIndex] = opportunity;
      } else {
        opportunities.push(opportunity);
      }
      eligibilityEvidenceByOpportunity.set(opportunity.id, eligibilityEvidence);
    },
  };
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
  store: MutableCoreActionStore = createRuntimeCoreActionStore(catalog),
): readonly string[] {
  const registered: string[] = [];

  for (const action of SITE_ACTIONS) {
    const definition: RuntimeActionDefinition = {
      name: action.name,
      description: action.description,
      inputSchema: action.inputSchema,
      effect: action.effect,
      availability: 'local-only',
      timeoutMs: 10_000,
      execute: (input) => action.handler(input, catalog.opportunities),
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
      execute: (input) => action.handler(input, store.context),
    };
    registered.push(runtime.actions.register(definition));
  }

  return registered;
}
