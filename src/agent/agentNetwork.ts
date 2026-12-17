/**
 * Typed contracts and runtime validators for the Open Agentic Web public
 * artifacts: the agent-manifest.json index and the resolved Neuro SAN agent
 * network definition (JSON).
 *
 * These validators enforce the MVP Profile 0.3 essentials so that malformed
 * published artifacts are rejected before any runtime would attempt to load
 * them. They do NOT prove end-to-end conformance (which also requires a
 * deployed HTTPS origin, a browser runtime, and a visitor LLM router) — see
 * docs/decisions/ADR-0004-open-agentic-web-runtime.md.
 */

import type { ValidationResult } from '../domain/validation';
import { failure, success, isRecord, type ValidationError } from '../domain/validation';

/** One network entry in the agent-manifest.json index. */
export interface AgentManifestNetwork {
  readonly name: string;
  readonly front_man: string;
  readonly hocon: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly sample_queries?: readonly string[];
}

/** The public agent-manifest.json structure. */
export interface AgentManifest {
  readonly brand: string;
  readonly networks: readonly AgentManifestNetwork[];
  readonly llm_router?: {
    readonly base_url?: string;
    readonly mock?: boolean;
    readonly byok_router?: string;
  };
  readonly deployment?: {
    readonly mode?: string;
    readonly self_contained_runtime?: boolean;
    readonly browser_mock?: boolean;
  };
  readonly actions?: {
    readonly version: number;
    readonly module?: string;
    readonly bridge?: string;
    readonly agentTools?: readonly string[];
  };
}

/** A single tool node in a Neuro SAN agent network definition. */
export interface NetworkTool {
  readonly name: string;
  readonly function?: {
    readonly description?: string;
    readonly parameters?: unknown;
  };
  readonly instructions?: string;
  readonly tools?: readonly string[];
  readonly toolbox?: string;
}

/** The resolved Neuro SAN agent network definition (JSON). */
export interface AgentNetworkDefinition {
  readonly metadata: {
    readonly description: string;
    readonly sample_queries?: readonly string[];
  };
  readonly llm_config: { readonly model_name: string };
  readonly max_steps: number;
  readonly tools: readonly NetworkTool[];
}

function describe(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return typeof value;
}

/** Validate an agent-manifest.json payload against the MVP essentials. */
export function validateAgentManifest(input: unknown): ValidationResult<AgentManifest> {
  const errors: ValidationError[] = [];
  if (!isRecord(input)) {
    return failure<AgentManifest>([
      { path: 'manifest', message: `Expected an object but received ${describe(input)}.` },
    ]);
  }
  const brand = input['brand'];
  if (typeof brand !== 'string' || brand.trim().length === 0) {
    errors.push({ path: 'brand', message: 'Expected a non-empty brand string.' });
  }
  const networks = input['networks'];
  if (!Array.isArray(networks) || networks.length === 0) {
    errors.push({ path: 'networks', message: 'Expected a non-empty array of networks.' });
    return failure<AgentManifest>(errors);
  }
  const seenNames = new Set<string>();
  const parsedNetworks: AgentManifestNetwork[] = [];
  for (let i = 0; i < networks.length; i += 1) {
    const net = networks[i];
    const path = `networks[${i}]`;
    if (!isRecord(net)) {
      errors.push({ path, message: `Expected an object but received ${describe(net)}.` });
      continue;
    }
    const name = net['name'];
    const frontMan = net['front_man'];
    const hocon = net['hocon'];
    if (typeof name !== 'string' || name.trim().length === 0) {
      errors.push({ path: `${path}.name`, message: 'Expected a non-empty network name.' });
    } else if (seenNames.has(name)) {
      errors.push({ path: `${path}.name`, message: `Duplicate network name: ${name}.` });
    } else {
      seenNames.add(name);
    }
    if (typeof frontMan !== 'string' || frontMan.trim().length === 0) {
      errors.push({ path: `${path}.front_man`, message: 'Expected a non-empty front_man.' });
    }
    if (typeof hocon !== 'string' || hocon.trim().length === 0) {
      errors.push({ path: `${path}.hocon`, message: 'Expected a non-empty hocon path or URL.' });
    }
    if (typeof name === 'string' && typeof frontMan === 'string' && typeof hocon === 'string') {
      const description = net['description'];
      const tags = net['tags'];
      const sampleQueries = net['sample_queries'];
      const network: AgentManifestNetwork = {
        name,
        front_man: frontMan,
        hocon,
        ...(typeof description === 'string' ? { description } : {}),
        ...(Array.isArray(tags) && tags.every((t) => typeof t === 'string')
          ? { tags: tags as string[] }
          : {}),
        ...(Array.isArray(sampleQueries) && sampleQueries.every((q) => typeof q === 'string')
          ? { sample_queries: sampleQueries as string[] }
          : {}),
      };
      parsedNetworks.push(network);
    }
  }
  if (errors.length > 0) {
    return failure<AgentManifest>(errors);
  }
  const deployment = input['deployment'];
  const actions = input['actions'];
  const manifest: AgentManifest = {
    brand: brand as string,
    networks: parsedNetworks,
    ...(isRecord(deployment)
      ? {
          deployment: {
            self_contained_runtime: deployment['self_contained_runtime'] === true,
            browser_mock: deployment['browser_mock'] === true,
            ...(typeof deployment['mode'] === 'string' ? { mode: deployment['mode'] } : {}),
          },
        }
      : {}),
    ...(isRecord(actions) && typeof actions['version'] === 'number'
      ? {
          actions: {
            version: actions['version'],
            ...(typeof actions['module'] === 'string' ? { module: actions['module'] } : {}),
            ...(typeof actions['bridge'] === 'string' ? { bridge: actions['bridge'] } : {}),
            ...(Array.isArray(actions['agentTools'])
              ? { agentTools: actions['agentTools'] as string[] }
              : {}),
          },
        }
      : {}),
  };
  return success(manifest);
}

/** Validate a resolved Neuro SAN agent network definition payload. */
export function validateAgentNetworkDefinition(
  input: unknown,
  expectedFrontMan: string,
): ValidationResult<AgentNetworkDefinition> {
  const errors: ValidationError[] = [];
  if (!isRecord(input)) {
    return failure<AgentNetworkDefinition>([
      { path: 'network', message: `Expected an object but received ${describe(input)}.` },
    ]);
  }
  const metadata = input['metadata'];
  const llmConfig = input['llm_config'];
  const maxSteps = input['max_steps'];
  const sampleQueriesRaw = isRecord(metadata) ? metadata['sample_queries'] : undefined;

  let metadataDescription: string | undefined;
  if (!isRecord(metadata)) {
    errors.push({ path: 'metadata.description', message: 'Expected a non-empty description.' });
  } else if (
    typeof metadata['description'] !== 'string' ||
    metadata['description'].trim().length === 0
  ) {
    errors.push({ path: 'metadata.description', message: 'Expected a non-empty description.' });
  } else {
    metadataDescription = metadata['description'];
  }

  let modelName: string | undefined;
  if (!isRecord(llmConfig)) {
    errors.push({ path: 'llm_config.model_name', message: 'Expected a model_name string.' });
  } else if (typeof llmConfig['model_name'] !== 'string') {
    errors.push({ path: 'llm_config.model_name', message: 'Expected a model_name string.' });
  } else {
    modelName = llmConfig['model_name'];
  }

  let maxStepsValue: number | undefined;
  if (typeof maxSteps !== 'number' || !Number.isFinite(maxSteps) || maxSteps <= 0) {
    errors.push({ path: 'max_steps', message: 'Expected a positive finite number.' });
  } else {
    maxStepsValue = maxSteps;
  }
  const tools = input['tools'];
  if (!Array.isArray(tools) || tools.length === 0) {
    errors.push({ path: 'tools', message: 'Expected a non-empty array of tools.' });
    return failure<AgentNetworkDefinition>(errors);
  }
  const seenNames = new Set<string>();
  const parsedTools: NetworkTool[] = [];
  for (let i = 0; i < tools.length; i += 1) {
    const tool = tools[i];
    const path = `tools[${i}]`;
    if (!isRecord(tool)) {
      errors.push({ path, message: `Expected an object but received ${describe(tool)}.` });
      continue;
    }
    const name = tool['name'];
    if (typeof name !== 'string' || name.trim().length === 0) {
      errors.push({ path: `${path}.name`, message: 'Expected a non-empty tool name.' });
      continue;
    }
    if (seenNames.has(name)) {
      errors.push({ path: `${path}.name`, message: `Duplicate tool name: ${name}.` });
      continue;
    }
    seenNames.add(name);
    const fn = tool['function'];
    const parsed: NetworkTool = {
      name,
      ...(isRecord(fn)
        ? {
            function: {
              ...(typeof fn['description'] === 'string' ? { description: fn['description'] } : {}),
              parameters: fn['parameters'],
            },
          }
        : {}),
      ...(typeof tool['instructions'] === 'string' ? { instructions: tool['instructions'] } : {}),
      ...(Array.isArray(tool['tools']) ? { tools: tool['tools'] as string[] } : {}),
      ...(typeof tool['toolbox'] === 'string' ? { toolbox: tool['toolbox'] } : {}),
    };
    parsedTools.push(parsed);
  }
  if (expectedFrontMan !== '' && !seenNames.has(expectedFrontMan)) {
    errors.push({
      path: 'tools',
      message: `Front agent "${expectedFrontMan}" is missing from the tools list.`,
    });
  }
  if (
    errors.length > 0 ||
    metadataDescription === undefined ||
    modelName === undefined ||
    maxStepsValue === undefined
  ) {
    return failure<AgentNetworkDefinition>(errors);
  }
  return success({
    metadata: {
      description: metadataDescription,
      ...(Array.isArray(sampleQueriesRaw) ? { sample_queries: sampleQueriesRaw as string[] } : {}),
    },
    llm_config: { model_name: modelName },
    max_steps: maxStepsValue,
    tools: parsedTools,
  });
}
