import type { OpportunityCatalog } from '../domain/opportunity';
import { SITE_ACTIONS } from './siteActions';
import type { NsdeployRuntime, RuntimeActionDefinition } from './runtimeContract';

/** Register WaveHunter-owned read actions with the official nsDeploy runtime. */
export function registerWaveHunterActions(
  runtime: NsdeployRuntime,
  catalog: OpportunityCatalog,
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
      execute: (input) => {
        return action.handler(input, catalog.opportunities);
      },
    };
    registered.push(runtime.actions.register(definition));
  }
  return registered;
}
