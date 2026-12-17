/**
 * Typed contracts and runtime validators for the Open Agentic Web public
 * artifacts: the agent-manifest.json index and the resolved Neuro SAN agent
 * network definition (JSON).
 *
 * These validators enforce the pinned MVP Profile 0.2 essentials so that
 * malformed published artifacts are rejected before any runtime would attempt
 * to load them. They do NOT prove end-to-end conformance (which also requires a
 * deployed HTTPS origin, a browser runtime, and a visitor LLM router) — see
 * docs/decisions/ADR-0004-open-agentic-web-runtime.md.
 *
 * Validation scope (what is enforced here vs. delegated):
 * - Locally verifiable here: structure, required fields, field types, enum
 *   values, duplicate names, front-agent presence, tool references, JSON Schema
 *   validity of tool parameters, and protocol field shape.
 * - Must be validated by the official runtime: whether a deployed origin
 *   actually loads, CORS enforcement, the LLM router behavior, and runtime
 *   interpretation of Neuro SAN semantics.
 * - Only provable in a real browser: cross-origin manifest/network loading
 *   after visitor consent, and end-to-end interoperability checks.
 */

import type { ValidationResult } from '../domain/validation';
import {
  failure,
  success,
  isRecord,
  parseHttpUrl,
  type ValidationError,
} from '../domain/validation';
import { validateJsonSchema, type JsonSchema } from '../domain/jsonSchema';

/** Protocol identifiers this site publishes. */
export const SUPPORTED_PROTOCOLS = {
  agentMcp: 'nsdeploy-agent-mcp/v1',
  linking: 'nsdeploy-link/v1',
} as const;

/** One network entry in the agent-manifest.json index. */
export interface AgentManifestNetwork {
  readonly name: string;
  readonly front_man: string;
  readonly hocon: string;
  readonly description?: string;
  readonly tags?: readonly string[];
  readonly sample_queries?: readonly string[];
}

/** The `llm_router` optional block of the manifest. */
export interface AgentManifestLlmRouter {
  readonly base_url?: string;
  readonly mock?: boolean;
  readonly byok_router?: string;
}

/** The `peer_policy` optional block of the manifest. */
export interface AgentManifestPeerPolicy {
  readonly mode: string;
  readonly deny_origins: readonly string[];
  readonly note?: string;
}

/** The `agent_mcp` optional block of the manifest. */
export interface AgentManifestAgentMcp {
  readonly protocol: string;
  readonly network: string;
  readonly front_man: string;
  readonly available: boolean;
  readonly reason?: string;
}

/** The `linking` optional block of the manifest. */
export interface AgentManifestLinking {
  readonly protocol: string;
  readonly exports: readonly AgentManifestLinkExport[];
  readonly imports: readonly AgentManifestLinkImport[];
  readonly link_updates?: { readonly mode: string };
}

/** A single exported link entry. */
export interface AgentManifestLinkExport {
  readonly network: string;
  readonly front_man: string;
  readonly aliases: readonly string[];
  readonly url: string;
}

/** A single imported link entry. */
export interface AgentManifestLinkImport {
  readonly network: string;
  readonly aliases?: readonly string[];
}

/** The `deployment` optional block of the manifest. */
export interface AgentManifestDeployment {
  readonly mode?: string;
  readonly self_contained_runtime?: boolean;
  readonly browser_mock?: boolean;
  readonly direct_byok?: boolean;
  readonly direct_mcp_requires_cors?: boolean;
  readonly public_mcp_facade?: boolean;
}

/** The `actions` optional block of the manifest. */
export interface AgentManifestActions {
  readonly version: number;
  readonly module?: string;
  readonly bridge?: string;
  readonly agentTools?: readonly string[];
}

/** The public agent-manifest.json structure. */
export interface AgentManifest {
  readonly brand: string;
  readonly networks: readonly AgentManifestNetwork[];
  readonly llm_router?: AgentManifestLlmRouter;
  readonly deployment?: AgentManifestDeployment;
  readonly actions?: AgentManifestActions;
  readonly peer_policy?: AgentManifestPeerPolicy;
  readonly agent_mcp?: AgentManifestAgentMcp;
  readonly linking?: AgentManifestLinking;
}

/** A single tool node in a Neuro SAN agent network definition. */
export interface NetworkLinkSlot {
  readonly callers: readonly string[];
}

export interface NetworkTool {
  readonly name: string;
  readonly function?: {
    readonly description?: string;
    readonly parameters?: JsonSchema;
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
  readonly link_slots?: Readonly<Record<string, NetworkLinkSlot>>;
  readonly link_labels?: Readonly<Record<string, string>>;
  readonly cruse?: { readonly version: number };
  readonly commondefs?: Readonly<Record<string, unknown>>;
}

function isValidNetworkReference(value: string): boolean {
  if (parseHttpUrl(value) !== undefined) return true;
  if (
    /^[a-z][a-z\d+.-]*:/i.test(value) ||
    value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\')
  )
    return false;
  const path = value.startsWith('./') ? value.slice(2) : value;
  return path.split('/').every((segment) => segment !== '' && segment !== '.' && segment !== '..');
}

function rejectUnknownKeys(
  record: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  errors: ValidationError[],
): void {
  for (const key of Object.keys(record))
    if (!allowed.includes(key))
      errors.push({ path: `${path}.${key}`, message: `Unsupported field: ${key}.` });
}

function describe(value: unknown): string {
  if (value === undefined) return 'undefined';
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'an array';
  return typeof value;
}

/**
 * Read a string array field. If the field is absent, returns `undefined`
 * without error. If present, every element must be a non-empty string; a
 * malformed array is an error (never silently dropped).
 */
function readStringArrayField(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
): readonly string[] | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (!Array.isArray(value)) {
    errors.push({ path, message: `Expected an array of strings but received ${describe(value)}.` });
    return undefined;
  }
  const out: string[] = [];
  for (const item of value) {
    if (typeof item !== 'string' || item.trim().length === 0) {
      errors.push({
        path,
        message: `Expected an array of non-empty strings but received an entry of type ${describe(item)}.`,
      });
      return undefined;
    }
    out.push(item);
  }
  return out;
}

function readNonEmptyStringField(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
): string | undefined {
  const value = record[key];
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push({ path, message: `Expected a non-empty string but received ${describe(value)}.` });
    return undefined;
  }
  return value;
}

/** Validate a protocol field against the supported protocol identifiers. */
function validateProtocol(
  value: unknown,
  path: string,
  allowed: readonly string[],
  errors: ValidationError[],
): string | undefined {
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push({
      path,
      message: `Expected a non-empty protocol string but received ${describe(value)}.`,
    });
    return undefined;
  }
  if (!allowed.some((candidate) => candidate === value)) {
    errors.push({
      path,
      message: `Unsupported or malformed protocol "${value}". Expected one of [${allowed.join(', ')}].`,
    });
    return undefined;
  }
  return value;
}

/** Validate an optional block that, when present, must be a well-formed object. */
function validateOptionalBlock(
  value: unknown,
  path: string,
  errors: ValidationError[],
): Record<string, unknown> | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (!isRecord(value)) {
    errors.push({ path, message: `Expected an object but received ${describe(value)}.` });
    return undefined;
  }
  return value;
}

/** Validate an optional block and parse it with a custom parser. */
function parseOptionalBlock<T>(
  record: Record<string, unknown>,
  key: string,
  path: string,
  errors: ValidationError[],
  parse: (block: Record<string, unknown>, path: string, errors: ValidationError[]) => T | undefined,
): T | undefined {
  const block = validateOptionalBlock(record[key], path, errors);
  if (block === undefined) {
    return undefined;
  }
  return parse(block, path, errors);
}

/** Validate an agent-manifest.json payload against the MVP Profile 0.2 essentials. */
export function validateAgentManifest(input: unknown): ValidationResult<AgentManifest> {
  const errors: ValidationError[] = [];
  if (!isRecord(input)) {
    return failure<AgentManifest>([
      { path: 'manifest', message: `Expected an object but received ${describe(input)}.` },
    ]);
  }
  const allowedManifestFields = new Set([
    'brand',
    'networks',
    'llm_router',
    'deployment',
    'actions',
    'peer_policy',
    'agent_mcp',
    'linking',
  ]);
  for (const key of Object.keys(input))
    if (!allowedManifestFields.has(key))
      errors.push({ path: key, message: `Unsupported manifest field: ${key}.` });
  const brand = readNonEmptyStringField(input, 'brand', 'brand', errors);
  const networksRaw = input['networks'];
  if (!Array.isArray(networksRaw) || networksRaw.length === 0) {
    errors.push({ path: 'networks', message: 'Expected a non-empty array of networks.' });
  }

  const seenNames = new Set<string>();
  const parsedNetworks: AgentManifestNetwork[] = [];
  if (Array.isArray(networksRaw)) {
    for (let i = 0; i < networksRaw.length; i += 1) {
      const net = networksRaw[i];
      const path = `networks[${i}]`;
      if (!isRecord(net)) {
        errors.push({ path, message: `Expected an object but received ${describe(net)}.` });
        continue;
      }
      rejectUnknownKeys(
        net,
        ['name', 'front_man', 'hocon', 'description', 'tags', 'sample_queries'],
        path,
        errors,
      );
      const name = readNonEmptyStringField(net, 'name', `${path}.name`, errors);
      const frontMan = readNonEmptyStringField(net, 'front_man', `${path}.front_man`, errors);
      const hocon = readNonEmptyStringField(net, 'hocon', `${path}.hocon`, errors);
      if (name !== undefined) {
        if (seenNames.has(name)) {
          errors.push({ path: `${path}.name`, message: `Duplicate network name: ${name}.` });
        } else {
          seenNames.add(name);
        }
      }
      const descriptionRaw = net['description'];
      const description = typeof descriptionRaw === 'string' ? descriptionRaw : undefined;
      if (descriptionRaw !== undefined && typeof descriptionRaw !== 'string')
        errors.push({
          path: `${path}.description`,
          message: `Expected a string but received ${describe(descriptionRaw)}.`,
        });
      if (hocon !== undefined && !isValidNetworkReference(hocon))
        errors.push({
          path: `${path}.hocon`,
          message: 'Expected a relative artifact path or absolute http(s) URL.',
        });
      const tags = readStringArrayField(net, 'tags', `${path}.tags`, errors);
      const sampleQueries = readStringArrayField(
        net,
        'sample_queries',
        `${path}.sample_queries`,
        errors,
      );
      if (name !== undefined && frontMan !== undefined && hocon !== undefined) {
        parsedNetworks.push({
          name,
          front_man: frontMan,
          hocon,
          ...(description !== undefined ? { description } : {}),
          ...(tags !== undefined ? { tags } : {}),
          ...(sampleQueries !== undefined ? { sample_queries: sampleQueries } : {}),
        });
      }
    }
  }

  const llmRouter = parseOptionalBlock(
    input,
    'llm_router',
    'llm_router',
    errors,
    (block, path, errs) => {
      rejectUnknownKeys(block, ['base_url', 'mock', 'byok_router'], path, errs);
      const baseUrl = block['base_url'];
      if (
        baseUrl !== undefined &&
        (typeof baseUrl !== 'string' || parseHttpUrl(baseUrl) === undefined)
      ) {
        errs.push({
          path: `${path}.base_url`,
          message: `Expected a valid http(s) URL but received ${describe(baseUrl)}.`,
        });
      }
      const byokRouter = block['byok_router'];
      if (
        byokRouter !== undefined &&
        (typeof byokRouter !== 'string' || parseHttpUrl(byokRouter) === undefined)
      ) {
        errs.push({
          path: `${path}.byok_router`,
          message: `Expected a non-empty string but received ${describe(byokRouter)}.`,
        });
      }
      if (block['mock'] !== undefined && typeof block['mock'] !== 'boolean') {
        errs.push({
          path: `${path}.mock`,
          message: `Expected a boolean but received ${describe(block['mock'])}.`,
        });
      }
      return {
        ...(typeof baseUrl === 'string' ? { base_url: baseUrl } : {}),
        ...(typeof block['mock'] === 'boolean' ? { mock: block['mock'] } : {}),
        ...(typeof byokRouter === 'string' ? { byok_router: byokRouter } : {}),
      };
    },
  );

  const peerPolicy = parseOptionalBlock(
    input,
    'peer_policy',
    'peer_policy',
    errors,
    (block, path, errs) => {
      rejectUnknownKeys(block, ['mode', 'deny_origins', 'note'], path, errs);
      const mode = readNonEmptyStringField(block, 'mode', `${path}.mode`, errs);
      const denyOrigins = readStringArrayField(block, 'deny_origins', `${path}.deny_origins`, errs);
      if (denyOrigins === undefined)
        errs.push({
          path: `${path}.deny_origins`,
          message: 'Required field must be an array of origins.',
        });
      else
        denyOrigins.forEach((origin, index) => {
          const parsed = parseHttpUrl(origin);
          if (parsed === undefined || parsed.origin !== origin)
            errs.push({
              path: `${path}.deny_origins[${index}]`,
              message: 'Expected an http(s) origin without a path.',
            });
        });
      const noteRaw = block['note'];
      const note = typeof noteRaw === 'string' ? noteRaw : undefined;
      if (noteRaw !== undefined && typeof noteRaw !== 'string')
        errs.push({
          path: `${path}.note`,
          message: `Expected a string but received ${describe(noteRaw)}.`,
        });
      if (mode !== 'closed' && mode !== 'open')
        errs.push({ path: `${path}.mode`, message: 'Expected one of [closed, open].' });
      if (mode === undefined || denyOrigins === undefined) {
        return undefined;
      }
      return { mode, deny_origins: denyOrigins, ...(note !== undefined ? { note } : {}) };
    },
  );

  const agentMcp = parseOptionalBlock(
    input,
    'agent_mcp',
    'agent_mcp',
    errors,
    (block, path, errs) => {
      rejectUnknownKeys(
        block,
        ['protocol', 'network', 'front_man', 'available', 'reason'],
        path,
        errs,
      );
      const protocol = validateProtocol(
        block['protocol'],
        `${path}.protocol`,
        [SUPPORTED_PROTOCOLS.agentMcp],
        errs,
      );
      const network = readNonEmptyStringField(block, 'network', `${path}.network`, errs);
      const frontMan = readNonEmptyStringField(block, 'front_man', `${path}.front_man`, errs);
      const available = block['available'];
      if (available !== undefined && typeof available !== 'boolean') {
        errs.push({
          path: `${path}.available`,
          message: `Expected a boolean but received ${describe(available)}.`,
        });
      }
      const reasonRaw = block['reason'];
      const reason = typeof reasonRaw === 'string' ? reasonRaw : undefined;
      if (reasonRaw !== undefined && typeof reasonRaw !== 'string')
        errs.push({
          path: `${path}.reason`,
          message: `Expected a string but received ${describe(reasonRaw)}.`,
        });
      if (
        protocol === undefined ||
        network === undefined ||
        frontMan === undefined ||
        typeof available !== 'boolean'
      ) {
        return undefined;
      }
      return {
        protocol,
        network,
        front_man: frontMan,
        available,
        ...(reason !== undefined ? { reason } : {}),
      };
    },
  );

  const linking = parseOptionalBlock(input, 'linking', 'linking', errors, (block, path, errs) => {
    rejectUnknownKeys(block, ['protocol', 'exports', 'imports', 'link_updates'], path, errs);
    const protocol = validateProtocol(
      block['protocol'],
      `${path}.protocol`,
      [SUPPORTED_PROTOCOLS.linking],
      errs,
    );
    const exportsRaw = block['exports'];
    const importsRaw = block['imports'];
    if (exportsRaw === undefined)
      errs.push({ path: `${path}.exports`, message: 'Required field must be an array.' });
    if (importsRaw === undefined)
      errs.push({ path: `${path}.imports`, message: 'Required field must be an array.' });
    if (exportsRaw !== undefined && !Array.isArray(exportsRaw)) {
      errs.push({
        path: `${path}.exports`,
        message: `Expected an array but received ${describe(exportsRaw)}.`,
      });
    }
    if (importsRaw !== undefined && !Array.isArray(importsRaw)) {
      errs.push({
        path: `${path}.imports`,
        message: `Expected an array but received ${describe(importsRaw)}.`,
      });
    }
    const exportsOut: AgentManifestLinkExport[] = [];
    if (Array.isArray(exportsRaw)) {
      for (let i = 0; i < exportsRaw.length; i += 1) {
        const entry = exportsRaw[i];
        const entryPath = `${path}.exports[${i}]`;
        if (!isRecord(entry)) {
          errs.push({
            path: entryPath,
            message: `Expected an object but received ${describe(entry)}.`,
          });
          continue;
        }
        rejectUnknownKeys(entry, ['network', 'front_man', 'aliases', 'url'], entryPath, errs);
        const network = readNonEmptyStringField(entry, 'network', `${entryPath}.network`, errs);
        const frontMan = readNonEmptyStringField(
          entry,
          'front_man',
          `${entryPath}.front_man`,
          errs,
        );
        const url = readNonEmptyStringField(entry, 'url', `${entryPath}.url`, errs);
        const aliases = readStringArrayField(entry, 'aliases', `${entryPath}.aliases`, errs) ?? [];
        if (network !== undefined && frontMan !== undefined && url !== undefined) {
          exportsOut.push({ network, front_man: frontMan, aliases, url });
        }
      }
    }
    const importsOut: AgentManifestLinkImport[] = [];
    if (Array.isArray(importsRaw)) {
      for (let i = 0; i < importsRaw.length; i += 1) {
        const entry = importsRaw[i];
        const entryPath = `${path}.imports[${i}]`;
        if (!isRecord(entry)) {
          errs.push({
            path: entryPath,
            message: `Expected an object but received ${describe(entry)}.`,
          });
          continue;
        }
        rejectUnknownKeys(entry, ['network', 'aliases'], entryPath, errs);
        const network = readNonEmptyStringField(entry, 'network', `${entryPath}.network`, errs);
        const aliases = readStringArrayField(entry, 'aliases', `${entryPath}.aliases`, errs);
        if (network !== undefined) {
          importsOut.push({ network, ...(aliases !== undefined ? { aliases } : {}) });
        }
      }
    }
    const linkUpdates = block['link_updates'];
    let parsedLinkUpdates: { mode: string } | undefined;
    if (linkUpdates !== undefined) {
      if (!isRecord(linkUpdates)) {
        errs.push({
          path: `${path}.link_updates`,
          message: `Expected an object but received ${describe(linkUpdates)}.`,
        });
      } else {
        rejectUnknownKeys(linkUpdates, ['mode'], `${path}.link_updates`, errs);
        const mode = readNonEmptyStringField(
          linkUpdates,
          'mode',
          `${path}.link_updates.mode`,
          errs,
        );
        if (mode !== undefined) {
          parsedLinkUpdates = { mode };
        }
      }
    }
    if (protocol === undefined) {
      return undefined;
    }
    return {
      protocol,
      exports: exportsOut,
      imports: importsOut,
      ...(parsedLinkUpdates !== undefined ? { link_updates: parsedLinkUpdates } : {}),
    };
  });

  const deployment = parseOptionalBlock(
    input,
    'deployment',
    'deployment',
    errors,
    (block, path, errs) => {
      rejectUnknownKeys(
        block,
        [
          'mode',
          'self_contained_runtime',
          'browser_mock',
          'direct_byok',
          'direct_mcp_requires_cors',
          'public_mcp_facade',
        ],
        path,
        errs,
      );
      const out: AgentManifestDeployment = {
        ...(typeof block['mode'] === 'string' ? { mode: block['mode'] } : {}),
        ...(typeof block['self_contained_runtime'] === 'boolean'
          ? { self_contained_runtime: block['self_contained_runtime'] }
          : {}),
        ...(typeof block['browser_mock'] === 'boolean'
          ? { browser_mock: block['browser_mock'] }
          : {}),
        ...(typeof block['direct_byok'] === 'boolean' ? { direct_byok: block['direct_byok'] } : {}),
        ...(typeof block['direct_mcp_requires_cors'] === 'boolean'
          ? { direct_mcp_requires_cors: block['direct_mcp_requires_cors'] }
          : {}),
        ...(typeof block['public_mcp_facade'] === 'boolean'
          ? { public_mcp_facade: block['public_mcp_facade'] }
          : {}),
      };
      if (
        block['mode'] !== undefined &&
        (typeof block['mode'] !== 'string' || block['mode'].trim() === '')
      ) {
        errs.push({
          path: `${path}.mode`,
          message: `Expected a non-empty string but received ${describe(block['mode'])}.`,
        });
      }
      for (const key of [
        'self_contained_runtime',
        'browser_mock',
        'direct_byok',
        'direct_mcp_requires_cors',
        'public_mcp_facade',
      ]) {
        const value = block[key];
        if (value !== undefined && typeof value !== 'boolean')
          errs.push({
            path: `${path}.${key}`,
            message: `Expected a boolean but received ${describe(value)}.`,
          });
      }
      return out;
    },
  );

  const actions = parseOptionalBlock(input, 'actions', 'actions', errors, (block, path, errs) => {
    rejectUnknownKeys(block, ['version', 'module', 'bridge', 'agentTools'], path, errs);
    const version = block['version'];
    if (typeof version !== 'number' || !Number.isFinite(version)) {
      errs.push({
        path: `${path}.version`,
        message: `Expected a number but received ${describe(version)}.`,
      });
      return undefined;
    }
    const agentTools = readStringArrayField(block, 'agentTools', `${path}.agentTools`, errs);
    const modulePath = block['module'];
    const bridgePath = block['bridge'];
    for (const [key, value] of [
      ['module', modulePath],
      ['bridge', bridgePath],
    ] as const) {
      if (value !== undefined && (typeof value !== 'string' || !isValidNetworkReference(value)))
        errs.push({
          path: `${path}.${key}`,
          message: 'Expected a safe relative artifact path or absolute http(s) URL.',
        });
    }
    if (agentTools !== undefined && new Set(agentTools).size !== agentTools.length)
      errs.push({ path: `${path}.agentTools`, message: 'Action names must be unique.' });
    return {
      version,
      ...(typeof modulePath === 'string' ? { module: modulePath } : {}),
      ...(typeof bridgePath === 'string' ? { bridge: bridgePath } : {}),
      ...(agentTools !== undefined ? { agentTools } : {}),
    };
  });

  if (agentMcp !== undefined) {
    const linkedNetwork = parsedNetworks.find((network) => network.name === agentMcp.network);
    if (linkedNetwork === undefined)
      errors.push({
        path: 'agent_mcp.network',
        message: `Unknown network reference: ${agentMcp.network}.`,
      });
    else if (linkedNetwork.front_man !== agentMcp.front_man)
      errors.push({
        path: 'agent_mcp.front_man',
        message: 'Does not match the referenced network front_man.',
      });
  }
  if (linking !== undefined)
    linking.exports.forEach((entry, index) => {
      const exportedNetwork = parsedNetworks.find((network) => network.name === entry.network);
      if (exportedNetwork === undefined)
        errors.push({
          path: `linking.exports[${index}].network`,
          message: `Unknown network reference: ${entry.network}.`,
        });
      else if (exportedNetwork.front_man !== entry.front_man)
        errors.push({
          path: `linking.exports[${index}].front_man`,
          message: 'Does not match the referenced network front_man.',
        });
      if (!isValidNetworkReference(entry.url))
        errors.push({
          path: `linking.exports[${index}].url`,
          message: 'Expected a safe relative network reference or absolute http(s) URL.',
        });
    });

  if (errors.length > 0 || brand === undefined || parsedNetworks.length === 0) {
    return failure<AgentManifest>(errors);
  }

  const manifest: AgentManifest = {
    brand,
    networks: parsedNetworks,
    ...(llmRouter !== undefined ? { llm_router: llmRouter } : {}),
    ...(deployment !== undefined ? { deployment } : {}),
    ...(actions !== undefined ? { actions } : {}),
    ...(peerPolicy !== undefined ? { peer_policy: peerPolicy } : {}),
    ...(agentMcp !== undefined ? { agent_mcp: agentMcp } : {}),
    ...(linking !== undefined ? { linking } : {}),
  };
  return success(manifest);
}

/**
 * Validate a resolved Neuro SAN agent network definition payload.
 *
 * Enforces required fields, duplicate tool names, front-agent presence, tool
 * references (the `tools` and `toolbox` fields must name existing tools), and
 * JSON Schema validity of tool `parameters`.
 */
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
  rejectUnknownKeys(
    input,
    [
      'metadata',
      'llm_config',
      'max_steps',
      'tools',
      'link_slots',
      'link_labels',
      'cruse',
      'commondefs',
    ],
    'network',
    errors,
  );
  const metadata = input['metadata'];
  const llmConfig = input['llm_config'];
  const maxSteps = input['max_steps'];

  let metadataDescription: string | undefined;
  let sampleQueries: readonly string[] | undefined;
  if (!isRecord(metadata)) {
    errors.push({ path: 'metadata.description', message: 'Expected a non-empty description.' });
  } else {
    rejectUnknownKeys(metadata, ['description', 'sample_queries'], 'metadata', errors);
    metadataDescription = readNonEmptyStringField(
      metadata,
      'description',
      'metadata.description',
      errors,
    );
    sampleQueries = readStringArrayField(
      metadata,
      'sample_queries',
      'metadata.sample_queries',
      errors,
    );
  }

  let modelName: string | undefined;
  if (!isRecord(llmConfig)) {
    errors.push({ path: 'llm_config.model_name', message: 'Expected a model_name string.' });
  } else {
    rejectUnknownKeys(llmConfig, ['model_name'], 'llm_config', errors);
    modelName = readNonEmptyStringField(llmConfig, 'model_name', 'llm_config.model_name', errors);
  }

  let maxStepsValue: number | undefined;
  if (typeof maxSteps !== 'number' || !Number.isFinite(maxSteps) || maxSteps <= 0) {
    errors.push({ path: 'max_steps', message: 'Expected a positive finite number.' });
  } else {
    maxStepsValue = maxSteps;
  }

  const toolsRaw = input['tools'];
  if (!Array.isArray(toolsRaw) || toolsRaw.length === 0) {
    errors.push({ path: 'tools', message: 'Expected a non-empty array of tools.' });
  }

  const seenNames = new Set<string>();
  const parsedTools: NetworkTool[] = [];
  if (Array.isArray(toolsRaw)) {
    for (let i = 0; i < toolsRaw.length; i += 1) {
      const tool = toolsRaw[i];
      const path = `tools[${i}]`;
      if (!isRecord(tool)) {
        errors.push({ path, message: `Expected an object but received ${describe(tool)}.` });
        continue;
      }
      rejectUnknownKeys(
        tool,
        ['name', 'function', 'instructions', 'tools', 'toolbox'],
        path,
        errors,
      );
      const name = readNonEmptyStringField(tool, 'name', `${path}.name`, errors);
      if (name === undefined) {
        continue;
      }
      if (seenNames.has(name)) {
        errors.push({ path: `${path}.name`, message: `Duplicate tool name: ${name}.` });
        continue;
      }
      seenNames.add(name);

      const fn = tool['function'];
      let parameters: JsonSchema | undefined;
      let functionBlock: NetworkTool['function'] | undefined;
      if (fn !== undefined) {
        if (!isRecord(fn)) {
          errors.push({
            path: `${path}.function`,
            message: `Expected an object but received ${describe(fn)}.`,
          });
        } else {
          rejectUnknownKeys(fn, ['description', 'parameters'], `${path}.function`, errors);
          const descriptionRaw = fn['description'];
          const description = typeof descriptionRaw === 'string' ? descriptionRaw : undefined;
          if (descriptionRaw !== undefined && typeof descriptionRaw !== 'string')
            errors.push({
              path: `${path}.function.description`,
              message: `Expected a string but received ${describe(descriptionRaw)}.`,
            });
          if (fn['parameters'] === undefined)
            errors.push({
              path: `${path}.function.parameters`,
              message: 'Function nodes must declare a parameter JSON Schema.',
            });
          if (fn['parameters'] !== undefined) {
            const paramsResult = validateJsonSchema(fn['parameters']);
            if (paramsResult.ok) {
              parameters = paramsResult.value;
            } else {
              for (const e of paramsResult.errors) {
                errors.push({ path: `${path}.function.parameters.${e.path}`, message: e.message });
              }
            }
          }
          functionBlock = {
            ...(description !== undefined ? { description } : {}),
            ...(parameters !== undefined ? { parameters } : {}),
          };
        }
      }
      const toolRefs = readStringArrayField(tool, 'tools', `${path}.tools`, errors);
      const toolbox =
        typeof tool['toolbox'] === 'string' && tool['toolbox'].trim().length > 0
          ? tool['toolbox']
          : undefined;
      if (tool['toolbox'] !== undefined && toolbox === undefined) {
        errors.push({
          path: `${path}.toolbox`,
          message: `Expected a non-empty string but received ${describe(tool['toolbox'])}.`,
        });
      }
      const instructionsRaw = tool['instructions'];
      const instructions = typeof instructionsRaw === 'string' ? instructionsRaw : undefined;
      if (instructionsRaw !== undefined && typeof instructionsRaw !== 'string')
        errors.push({
          path: `${path}.instructions`,
          message: `Expected a string but received ${describe(instructionsRaw)}.`,
        });

      parsedTools.push({
        name,
        ...(functionBlock !== undefined ? { function: functionBlock } : {}),
        ...(instructions !== undefined ? { instructions } : {}),
        ...(toolRefs !== undefined ? { tools: toolRefs } : {}),
        ...(toolbox !== undefined ? { toolbox } : {}),
      });
    }

    // Cross-validate tool references: every referenced name must be a tool node
    // or an explicitly declared link slot.
    const declaredLinkSlots = isRecord(input['link_slots'])
      ? new Set(Object.keys(input['link_slots']))
      : new Set<string>();
    for (let i = 0; i < parsedTools.length; i += 1) {
      const tool = parsedTools[i];
      if (tool === undefined) {
        continue;
      }
      const path = `tools[${i}]`;
      if (tool.tools !== undefined) {
        for (const ref of tool.tools) {
          if (!seenNames.has(ref) && !declaredLinkSlots.has(ref)) {
            errors.push({
              path: `${path}.tools`,
              message: `Tool reference "${ref}" does not name an existing tool.`,
            });
          }
        }
      }
      if (tool.toolbox !== undefined && !seenNames.has(tool.toolbox)) {
        errors.push({
          path: `${path}.toolbox`,
          message: `Toolbox reference "${tool.toolbox}" does not name an existing tool.`,
        });
      }
    }
  }

  if (expectedFrontMan !== '' && !seenNames.has(expectedFrontMan)) {
    errors.push({
      path: 'tools',
      message: `Front agent "${expectedFrontMan}" is missing from the tools list.`,
    });
  }

  let linkSlots: AgentNetworkDefinition['link_slots'];
  const linkSlotsRaw = input['link_slots'];
  if (linkSlotsRaw !== undefined) {
    if (!isRecord(linkSlotsRaw)) {
      errors.push({
        path: 'link_slots',
        message: `Expected an object but received ${describe(linkSlotsRaw)}.`,
      });
    } else {
      const parsedSlots: Record<string, { callers: readonly string[] }> = {};
      for (const [slotName, rawSlot] of Object.entries(linkSlotsRaw)) {
        if (slotName.trim() === '') {
          errors.push({ path: 'link_slots', message: 'Link slot names must be non-empty.' });
          continue;
        }
        if (!isRecord(rawSlot)) {
          errors.push({ path: `link_slots.${slotName}`, message: 'Expected a link slot object.' });
          continue;
        }
        rejectUnknownKeys(rawSlot, ['callers'], `link_slots.${slotName}`, errors);
        const callers = readStringArrayField(
          rawSlot,
          'callers',
          `link_slots.${slotName}.callers`,
          errors,
        );
        if (callers === undefined || callers.length === 0)
          errors.push({
            path: `link_slots.${slotName}.callers`,
            message: 'Expected at least one caller name.',
          });
        else parsedSlots[slotName] = { callers };
      }
      linkSlots = parsedSlots;
    }
  }
  let linkLabels: AgentNetworkDefinition['link_labels'];
  const linkLabelsRaw = input['link_labels'];
  if (linkLabelsRaw !== undefined) {
    if (!isRecord(linkLabelsRaw)) {
      errors.push({
        path: 'link_labels',
        message: `Expected an object but received ${describe(linkLabelsRaw)}.`,
      });
    } else {
      const parsedLabels: Record<string, string> = {};
      for (const [linkName, rawLabel] of Object.entries(linkLabelsRaw)) {
        if (typeof rawLabel !== 'string' || rawLabel.trim() === '')
          errors.push({ path: `link_labels.${linkName}`, message: 'Expected a non-empty label.' });
        else parsedLabels[linkName] = rawLabel;
      }
      linkLabels = parsedLabels;
    }
  }

  if (linkSlots !== undefined) {
    for (const [slotName, slot] of Object.entries(linkSlots)) {
      slot.callers.forEach((caller) => {
        if (!seenNames.has(caller))
          errors.push({
            path: `link_slots.${slotName}.callers`,
            message: `Unknown caller tool: ${caller}.`,
          });
        const callerTool = parsedTools.find((tool) => tool.name === caller);
        if (callerTool !== undefined && !(callerTool.tools ?? []).includes(slotName))
          errors.push({
            path: `link_slots.${slotName}.callers`,
            message: `Caller ${caller} does not reference link slot ${slotName}.`,
          });
      });
      if (!parsedTools.some((tool) => tool.tools?.includes(slotName)))
        errors.push({
          path: `link_slots.${slotName}`,
          message: 'A declared link slot must be referenced by a network tool.',
        });
    }
  }

  const cruseRaw = input['cruse'];
  let cruse: AgentNetworkDefinition['cruse'];
  if (cruseRaw !== undefined) {
    if (!isRecord(cruseRaw))
      errors.push({
        path: 'cruse',
        message: `Expected an object but received ${describe(cruseRaw)}.`,
      });
    else {
      rejectUnknownKeys(cruseRaw, ['version'], 'cruse', errors);
      const version = cruseRaw['version'];
      if (typeof version !== 'number' || !Number.isInteger(version) || version < 1)
        errors.push({ path: 'cruse.version', message: 'Expected a positive integer.' });
      else cruse = { version };
    }
  }
  const commondefsRaw = input['commondefs'];
  let commondefs: AgentNetworkDefinition['commondefs'];
  if (commondefsRaw !== undefined) {
    if (!isRecord(commondefsRaw))
      errors.push({
        path: 'commondefs',
        message: `Expected an object but received ${describe(commondefsRaw)}.`,
      });
    else {
      rejectUnknownKeys(commondefsRaw, ['replacement_strings'], 'commondefs', errors);
      const replacements = commondefsRaw['replacement_strings'];
      if (replacements !== undefined) {
        if (!isRecord(replacements))
          errors.push({
            path: 'commondefs.replacement_strings',
            message: 'Expected an object of string values.',
          });
        else
          for (const [key, value] of Object.entries(replacements))
            if (typeof value !== 'string')
              errors.push({
                path: `commondefs.replacement_strings.${key}`,
                message: 'Expected a string.',
              });
      }
      commondefs = commondefsRaw;
    }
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
      ...(sampleQueries !== undefined ? { sample_queries: sampleQueries } : {}),
    },
    llm_config: { model_name: modelName },
    max_steps: maxStepsValue,
    tools: parsedTools,
    ...(linkSlots !== undefined ? { link_slots: linkSlots } : {}),
    ...(linkLabels !== undefined ? { link_labels: linkLabels } : {}),
    ...(cruse !== undefined ? { cruse } : {}),
    ...(commondefs !== undefined ? { commondefs } : {}),
  });
}
