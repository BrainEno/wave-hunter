/**
 * Deterministic static publisher-node generator and cross-file contract
 * validator.
 *
 * Given structured guidelines data (`PeerGuidelinesPayload`) and a narrow
 * node configuration, this module emits:
 *   - `agent-manifest.json` (validated via `validateAgentManifest`)
 *   - `<networkName>.network.json` (validated via `validateAgentNetworkDefinition`)
 *   - `guidelines.json` (validated via `validatePeerGuidelinesArtifact`)
 *   - optional `links.json` (for `nsdeploy-link/v1` companion export)
 *
 * Single-source-of-truth guarantee: the network metadata description, agent
 * instructions, embedded canonical guidelines JSON, sample queries, and
 * manifest entries are all derived deterministically from the validated
 * `guidelines` payload. `verifyNodeRegeneration` asserts round-trip equality.
 */

import {
  SUPPORTED_PROTOCOLS,
  validateAgentManifest,
  validateAgentNetworkDefinition,
} from '../agent/agentNetwork';
import { validatePeerGuidelinesArtifact, type PeerGuidelinesPayload } from '../agent/peerResult';
import {
  failure,
  isRecord,
  success,
  type ValidationError,
  type ValidationResult,
} from '../domain/validation';
import type {
  BundleCheckItem,
  PublisherLinksFile,
  PublisherNodeBundle,
  PublisherNodeConfig,
  PublisherNodeValidationReport,
  SerializedPublisherNode,
} from './types';

export const DEFAULT_MODEL_NAME = 'alibaba/qwen3.8-flash';
export const DEFAULT_MAX_STEPS = 4;
export const UNUSED_PEER_ROUTER_URL = 'https://peer-router-must-not-be-used.invalid/v1';

const NETWORK_NAME_PATTERN = /^[a-z][a-z0-9_]{1,62}$/;
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,62}$/;
const DEFAULT_TAGS: readonly string[] = ['fictional', 'synthetic-test-fixture'];
const DEFAULT_POLICY_NOTE = 'This fictional node publishes only one read-only network.';

/** Canonicalize JSON keys recursively so serialization and equality are stable. */
export function canonicalizeJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalizeJson);
  }
  if (isRecord(value)) {
    const sorted: Record<string, unknown> = {};
    for (const key of Object.keys(value).sort()) {
      const entry = value[key];
      if (entry !== undefined) {
        sorted[key] = canonicalizeJson(entry);
      }
    }
    return sorted;
  }
  return value;
}

/** Stable deep equality check over JSON-serializable values. */
export function deepJsonEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(canonicalizeJson(left)) === JSON.stringify(canonicalizeJson(right));
}

function validateConfig(
  config: PublisherNodeConfig,
  errors: ValidationError[],
): {
  networkName: string;
  frontAgentName: string;
  slug: string;
  modelName: string;
  maxSteps: number;
  tags: readonly string[];
  denyOrigins: readonly string[];
  policyNote: string;
} {
  if (!NETWORK_NAME_PATTERN.test(config.networkName)) {
    errors.push({
      path: 'config.networkName',
      message: 'Expected a lowercase snake_case network identifier (2-63 chars).',
    });
  }
  if (!NETWORK_NAME_PATTERN.test(config.frontAgentName)) {
    errors.push({
      path: 'config.frontAgentName',
      message: 'Expected a lowercase snake_case front-agent identifier (2-63 chars).',
    });
  }
  if (!SLUG_PATTERN.test(config.slug)) {
    errors.push({
      path: 'config.slug',
      message: 'Expected a lowercase kebab-case slug (2-63 chars).',
    });
  }
  const maxSteps = config.maxSteps ?? DEFAULT_MAX_STEPS;
  if (!Number.isInteger(maxSteps) || maxSteps < 1 || maxSteps > 16) {
    errors.push({
      path: 'config.maxSteps',
      message: 'Expected an integer between 1 and 16.',
    });
  }
  const modelName = (config.modelName ?? DEFAULT_MODEL_NAME).trim();
  if (modelName === '') {
    errors.push({
      path: 'config.modelName',
      message: 'Expected a non-empty model name.',
    });
  }
  const denyOrigins = config.denyOrigins ?? [];
  for (const [index, origin] of denyOrigins.entries()) {
    try {
      const parsed = new URL(origin);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        errors.push({
          path: `config.denyOrigins[${index}]`,
          message: 'Expected an http(s) origin.',
        });
      }
    } catch {
      errors.push({
        path: `config.denyOrigins[${index}]`,
        message: 'Expected a valid URL origin.',
      });
    }
  }
  const tags =
    config.tags !== undefined && config.tags.length > 0 ? [...config.tags] : [...DEFAULT_TAGS];
  return {
    networkName: config.networkName,
    frontAgentName: config.frontAgentName,
    slug: config.slug,
    modelName,
    maxSteps,
    tags,
    denyOrigins: [...denyOrigins],
    policyNote: (config.policyNote ?? DEFAULT_POLICY_NOTE).trim() || DEFAULT_POLICY_NOTE,
  };
}

/**
 * Derive agent instructions embedding the canonical `guidelines.json` payload.
 * Extracting the JSON line after the preamble recovers the exact source record.
 */
export function buildAgentInstructions(guidelines: PeerGuidelinesPayload): string {
  const embedded = JSON.stringify(guidelines);
  return [
    `You represent ${guidelines.publication.name}, a fictional publisher used only for browser interoperability testing.`,
    'Never imply this publication exists or that these are real publisher rules.',
    'Return only the exact JSON record below, with no Markdown, no additional claims, and no changed values.',
    'Preserve all evidence fields and unknown values exactly as published.',
    embedded,
  ].join('\n');
}

/**
 * Extract the embedded `guidelines.json` object from an agent's instructions.
 * Looks for the final standalone JSON object line so both generated nodes and
 * the hand-authored `public/fictional-peer/` fixture are supported.
 */
export function extractEmbeddedGuidelinesJson(instructions: string): ValidationResult<unknown> {
  const lines = instructions
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('{') && line.endsWith('}'));
  const candidate = lines[lines.length - 1];
  if (candidate === undefined) {
    return failure([
      {
        path: 'network.tools[0].instructions',
        message: 'No embedded guidelines JSON object found in the front-agent instructions.',
      },
    ]);
  }
  try {
    return success(JSON.parse(candidate) as unknown);
  } catch {
    return failure([
      {
        path: 'network.tools[0].instructions',
        message: 'Embedded guidelines payload in instructions is not valid JSON.',
      },
    ]);
  }
}

/** Build a deterministic sample-query list derived from the guidelines data. */
function buildSampleQueries(
  guidelines: PeerGuidelinesPayload,
  override?: readonly string[],
): readonly string[] {
  if (override !== undefined && override.length > 0) {
    return [...override];
  }
  const genreSummary = guidelines.opportunity.genres.join(', ');
  return [
    `Return the structured fictional guidelines for ${guidelines.publication.name}.`,
    `Show evidence for ${genreSummary} submission rules at ${guidelines.publication.name}.`,
  ];
}

/**
 * Generate a complete, validated static publisher-node bundle from a single
 * structured guidelines record and narrow node config.
 */
export function generatePublisherNode(
  rawGuidelines: unknown,
  config: PublisherNodeConfig,
): ValidationResult<PublisherNodeBundle> {
  const errors: ValidationError[] = [];
  const guidelinesResult = validatePeerGuidelinesArtifact(rawGuidelines);
  if (!guidelinesResult.ok) {
    guidelinesResult.errors.forEach((error) =>
      errors.push({ path: `guidelines.${error.path}`, message: error.message }),
    );
  }
  const normalizedConfig = validateConfig(config, errors);
  if (errors.length > 0 || !guidelinesResult.ok) {
    return failure(errors);
  }

  const guidelines = guidelinesResult.value;
  const networkFile = `${normalizedConfig.networkName}.network.json`;
  const publicationName = guidelines.publication.name;
  const brand =
    config.brand !== undefined && config.brand.trim() !== ''
      ? config.brand.trim()
      : `${publicationName} — fictional interoperability fixture`;
  const sampleQueries = buildSampleQueries(guidelines, config.sampleQueries);

  const rawLinks: PublisherLinksFile | undefined = config.includeLinksFile
    ? {
        protocol: SUPPORTED_PROTOCOLS.linking,
        exports: [
          {
            network: normalizedConfig.networkName,
            front_man: normalizedConfig.frontAgentName,
            aliases: [normalizedConfig.networkName, normalizedConfig.frontAgentName],
            url: normalizedConfig.networkName,
            label: `${publicationName} (fictional demo)`,
          },
        ],
      }
    : undefined;

  const rawManifest: unknown = {
    brand,
    networks: [
      {
        name: normalizedConfig.networkName,
        front_man: normalizedConfig.frontAgentName,
        hocon: `./${networkFile}`,
        description: `Returns the clearly synthetic ${publicationName} guideline fixture for interoperability testing.`,
        tags: normalizedConfig.tags,
        sample_queries: sampleQueries,
      },
    ],
    llm_router: {
      base_url: UNUSED_PEER_ROUTER_URL,
      mock: false,
      byok_router: UNUSED_PEER_ROUTER_URL,
    },
    peer_policy: {
      mode: 'closed',
      deny_origins: normalizedConfig.denyOrigins,
      note: normalizedConfig.policyNote,
    },
    ...(rawLinks !== undefined
      ? {
          linking: {
            protocol: SUPPORTED_PROTOCOLS.linking,
            exports: rawLinks.exports.map(({ network, front_man, aliases, url }) => ({
              network,
              front_man,
              aliases,
              url,
            })),
            imports: [],
            link_updates: { mode: 'browser-local' },
          },
        }
      : {}),
    deployment: {
      mode: 'static',
      self_contained_runtime: true,
      browser_mock: false,
      direct_byok: true,
      direct_mcp_requires_cors: true,
      public_mcp_facade: false,
    },
  };

  const manifestResult = validateAgentManifest(rawManifest);
  if (!manifestResult.ok) {
    return failure(
      manifestResult.errors.map((error) => ({
        path: `manifest.${error.path}`,
        message: error.message,
      })),
    );
  }

  const rawNetwork: unknown = {
    metadata: {
      description: `Synthetic ${publicationName} publisher network (${guidelines.opportunity.id}). This is a fictional interoperability fixture, not a real publication.`,
      sample_queries: sampleQueries,
    },
    llm_config: {
      model_name: normalizedConfig.modelName,
    },
    max_steps: normalizedConfig.maxSteps,
    cruse: {
      version: 1,
    },
    tools: [
      {
        name: normalizedConfig.frontAgentName,
        function: {
          description: `Returns the exact synthetic ${publicationName} guidelines and evidence as JSON.`,
          parameters: {
            type: 'object',
            properties: {
              request: {
                type: 'string',
                description: 'A short request for the synthetic guideline fixture.',
              },
            },
            required: ['request'],
            additionalProperties: false,
          },
        },
        instructions: buildAgentInstructions(guidelines),
        tools: [],
      },
    ],
  };

  const networkResult = validateAgentNetworkDefinition(rawNetwork, normalizedConfig.frontAgentName);
  if (!networkResult.ok) {
    return failure(
      networkResult.errors.map((error) => ({
        path: `network.${error.path}`,
        message: error.message,
      })),
    );
  }

  return success({
    slug: normalizedConfig.slug,
    networkName: normalizedConfig.networkName,
    frontAgentName: normalizedConfig.frontAgentName,
    files: {
      manifestFile: 'agent-manifest.json',
      networkFile,
      guidelinesFile: 'guidelines.json',
      ...(rawLinks !== undefined ? { linksFile: 'links.json' as const } : {}),
    },
    manifest: manifestResult.value,
    network: networkResult.value,
    guidelines,
    ...(rawLinks !== undefined ? { links: rawLinks } : {}),
  });
}

function validateLinksShape(
  rawLinks: unknown,
  errors: ValidationError[],
): PublisherLinksFile | undefined {
  if (!isRecord(rawLinks)) {
    errors.push({ path: 'links', message: 'Expected links.json to be a JSON object.' });
    return undefined;
  }
  const allowedTop = new Set(['protocol', 'exports']);
  for (const key of Object.keys(rawLinks)) {
    if (!allowedTop.has(key)) {
      errors.push({ path: `links.${key}`, message: `Unsupported links.json field: ${key}.` });
    }
  }
  if (rawLinks['protocol'] !== SUPPORTED_PROTOCOLS.linking) {
    errors.push({
      path: 'links.protocol',
      message: `Expected protocol "${SUPPORTED_PROTOCOLS.linking}".`,
    });
  }
  const exportsRaw = rawLinks['exports'];
  if (!Array.isArray(exportsRaw) || exportsRaw.length === 0) {
    errors.push({ path: 'links.exports', message: 'Expected a non-empty exports array.' });
    return undefined;
  }
  const parsedExports: PublisherLinksFile['exports'][number][] = [];
  exportsRaw.forEach((entry, index) => {
    const path = `links.exports[${index}]`;
    if (!isRecord(entry)) {
      errors.push({ path, message: 'Expected an object.' });
      return;
    }
    const allowedEntry = new Set(['network', 'front_man', 'aliases', 'url', 'label']);
    for (const key of Object.keys(entry)) {
      if (!allowedEntry.has(key)) {
        errors.push({ path: `${path}.${key}`, message: `Unsupported field: ${key}.` });
      }
    }
    const network = entry['network'];
    const frontMan = entry['front_man'];
    const aliases = entry['aliases'];
    const url = entry['url'];
    const label = entry['label'];
    if (typeof network !== 'string' || network.trim() === '') {
      errors.push({ path: `${path}.network`, message: 'Expected a non-empty network name.' });
    }
    if (typeof frontMan !== 'string' || frontMan.trim() === '') {
      errors.push({ path: `${path}.front_man`, message: 'Expected a non-empty front_man.' });
    }
    if (
      !Array.isArray(aliases) ||
      aliases.length === 0 ||
      !aliases.every((item: unknown) => typeof item === 'string' && item.trim() !== '')
    ) {
      errors.push({ path: `${path}.aliases`, message: 'Expected a non-empty array of aliases.' });
    }
    if (typeof url !== 'string' || url.trim() === '') {
      errors.push({ path: `${path}.url`, message: 'Expected a non-empty url value.' });
    }
    if (label !== undefined && (typeof label !== 'string' || label.trim() === '')) {
      errors.push({ path: `${path}.label`, message: 'Expected a non-empty label when present.' });
    }
    if (
      typeof network === 'string' &&
      typeof frontMan === 'string' &&
      Array.isArray(aliases) &&
      aliases.every((item: unknown): item is string => typeof item === 'string') &&
      typeof url === 'string'
    ) {
      parsedExports.push({
        network,
        front_man: frontMan,
        aliases,
        url,
        ...(typeof label === 'string' ? { label } : {}),
      });
    }
  });
  if (parsedExports.length === 0) return undefined;
  return { protocol: SUPPORTED_PROTOCOLS.linking, exports: parsedExports };
}

/**
 * Validate a publisher-node bundle (generated or externally loaded) across
 * every schema and cross-file binding contract.
 */
export function validatePublisherNodeBundle(input: {
  readonly manifest: unknown;
  readonly network: unknown;
  readonly guidelines: unknown;
  readonly links?: unknown;
  readonly expectedRouterPlaceholder?: boolean;
}): PublisherNodeValidationReport {
  const errors: ValidationError[] = [];
  const checks: BundleCheckItem[] = [];

  const manifestResult = validateAgentManifest(input.manifest);
  if (!manifestResult.ok) {
    manifestResult.errors.forEach((error) =>
      errors.push({ path: `manifest.${error.path}`, message: error.message }),
    );
    checks.push({
      id: 'manifest-schema',
      label: 'Manifest schema (agent-manifest.json)',
      status: 'fail',
      detail: manifestResult.errors.map((e) => `${e.path}: ${e.message}`).join('; '),
    });
  } else {
    checks.push({
      id: 'manifest-schema',
      label: 'Manifest schema (agent-manifest.json)',
      status: 'pass',
      detail: `Valid manifest for "${manifestResult.value.brand}" with ${manifestResult.value.networks.length} network(s).`,
    });
  }

  const guidelinesResult = validatePeerGuidelinesArtifact(input.guidelines);
  if (!guidelinesResult.ok) {
    guidelinesResult.errors.forEach((error) =>
      errors.push({ path: `guidelines.${error.path}`, message: error.message }),
    );
    checks.push({
      id: 'guidelines-schema',
      label: 'Guidelines schema (guidelines.json)',
      status: 'fail',
      detail: guidelinesResult.errors.map((e) => `${e.path}: ${e.message}`).join('; '),
    });
  } else {
    checks.push({
      id: 'guidelines-schema',
      label: 'Guidelines schema (guidelines.json)',
      status: 'pass',
      detail: `Valid synthetic guidelines for "${guidelinesResult.value.publication.name}" (${guidelinesResult.value.evidence.length} evidence record(s)).`,
    });
  }

  const primaryNetwork = manifestResult.ok ? manifestResult.value.networks[0] : undefined;
  const networkResult =
    primaryNetwork !== undefined
      ? validateAgentNetworkDefinition(input.network, primaryNetwork.front_man)
      : validateAgentNetworkDefinition(input.network, '');

  if (!networkResult.ok) {
    networkResult.errors.forEach((error) =>
      errors.push({ path: `network.${error.path}`, message: error.message }),
    );
    checks.push({
      id: 'network-schema',
      label: 'Network schema (<network>.network.json)',
      status: 'fail',
      detail: networkResult.errors.map((e) => `${e.path}: ${e.message}`).join('; '),
    });
  } else {
    checks.push({
      id: 'network-schema',
      label: 'Network schema (<network>.network.json)',
      status: 'pass',
      detail: `Valid Neuro SAN network definition with ${networkResult.value.tools.length} tool(s).`,
    });
  }

  // Front-agent consistency check.
  if (primaryNetwork !== undefined && networkResult.ok) {
    const frontTool = networkResult.value.tools.find(
      (tool) => tool.name === primaryNetwork.front_man,
    );
    if (frontTool === undefined) {
      errors.push({
        path: 'network.tools',
        message: `Front agent "${primaryNetwork.front_man}" from manifest is absent in network definition.`,
      });
      checks.push({
        id: 'front-agent-match',
        label: 'Manifest ↔ network front_man binding',
        status: 'fail',
        detail: `Manifest front_man "${primaryNetwork.front_man}" not found in network tools.`,
      });
    } else {
      checks.push({
        id: 'front-agent-match',
        label: 'Manifest ↔ network front_man binding',
        status: 'pass',
        detail: `Both artifacts agree on front_man "${primaryNetwork.front_man}".`,
      });
    }
  } else {
    checks.push({
      id: 'front-agent-match',
      label: 'Manifest ↔ network front_man binding',
      status: 'fail',
      detail: 'Skipped because manifest or network failed schema validation.',
    });
  }

  // Description binding check (proves metadata references the same publication).
  if (guidelinesResult.ok && networkResult.ok) {
    const pubName = guidelinesResult.value.publication.name;
    const desc = networkResult.value.metadata.description;
    if (!desc.includes(pubName)) {
      errors.push({
        path: 'network.metadata.description',
        message: `Network description does not reference publication name "${pubName}".`,
      });
      checks.push({
        id: 'description-binding',
        label: 'Network description references publication',
        status: 'fail',
        detail: `Expected description to include "${pubName}".`,
      });
    } else {
      checks.push({
        id: 'description-binding',
        label: 'Network description references publication',
        status: 'pass',
        detail: `Network description references "${pubName}".`,
      });
    }
  } else {
    checks.push({
      id: 'description-binding',
      label: 'Network description references publication',
      status: 'fail',
      detail: 'Skipped because guidelines or network failed schema validation.',
    });
  }

  // Single-source-of-truth check: embedded JSON in instructions matches guidelines.json.
  if (guidelinesResult.ok && networkResult.ok && primaryNetwork !== undefined) {
    const frontTool = networkResult.value.tools.find(
      (tool) => tool.name === primaryNetwork.front_man,
    );
    const extracted =
      frontTool !== undefined && frontTool.instructions !== undefined
        ? extractEmbeddedGuidelinesJson(frontTool.instructions)
        : failure([{ path: 'network.tools', message: 'Front tool or instructions missing.' }]);
    if (!extracted.ok) {
      extracted.errors.forEach((error) => errors.push(error));
      checks.push({
        id: 'embedded-guidelines-match',
        label: 'Embedded instructions match guidelines.json',
        status: 'fail',
        detail: extracted.errors.map((e) => e.message).join('; '),
      });
    } else if (!deepJsonEqual(extracted.value, guidelinesResult.value)) {
      errors.push({
        path: 'network.tools[0].instructions',
        message: 'Embedded guidelines JSON inside agent instructions drifted from guidelines.json.',
      });
      checks.push({
        id: 'embedded-guidelines-match',
        label: 'Embedded instructions match guidelines.json',
        status: 'fail',
        detail: 'Embedded JSON payload does not deeply equal guidelines.json.',
      });
    } else {
      checks.push({
        id: 'embedded-guidelines-match',
        label: 'Embedded instructions match guidelines.json',
        status: 'pass',
        detail: 'Embedded JSON in front-agent instructions deeply equals guidelines.json.',
      });
    }
  } else {
    checks.push({
      id: 'embedded-guidelines-match',
      label: 'Embedded instructions match guidelines.json',
      status: 'fail',
      detail: 'Skipped because guidelines or network failed schema validation.',
    });
  }

  // Fictional safeguard: fixture URLs must stay on reserved `.invalid` hosts.
  if (guidelinesResult.ok) {
    const submissionUrl = guidelinesResult.value.opportunity.officialSubmissionUrl;
    const isInvalidTld = (() => {
      try {
        return new URL(submissionUrl).hostname.endsWith('.invalid');
      } catch {
        return false;
      }
    })();
    if (
      guidelinesResult.value.synthetic === true &&
      guidelinesResult.value.publication.fictional === true &&
      isInvalidTld
    ) {
      checks.push({
        id: 'fictional-safeguard',
        label: 'Fictional fixture isolation safeguard',
        status: 'pass',
        detail: 'Marked synthetic & fictional; submission URL uses RFC 2606 .invalid domain.',
      });
    } else {
      errors.push({
        path: 'guidelines.opportunity.officialSubmissionUrl',
        message: 'Fictional fixture submission URL must use the reserved .invalid TLD.',
      });
      checks.push({
        id: 'fictional-safeguard',
        label: 'Fictional fixture isolation safeguard',
        status: 'fail',
        detail: 'Submission URL must use a reserved .invalid domain for fictional demo nodes.',
      });
    }
  }

  // Peer router isolation check: peer manifests should never override caller router.
  if (input.expectedRouterPlaceholder !== false && manifestResult.ok) {
    const baseUrl = manifestResult.value.llm_router?.base_url ?? '';
    const usesInvalidHost = (() => {
      if (baseUrl === '') return false;
      try {
        return new URL(baseUrl).hostname.endsWith('.invalid');
      } catch {
        return false;
      }
    })();
    if (usesInvalidHost) {
      checks.push({
        id: 'router-placeholder',
        label: 'Non-routing placeholder llm_router',
        status: 'pass',
        detail: `Peer manifest uses non-routable placeholder (${baseUrl}) so callers keep their own router.`,
      });
    } else {
      errors.push({
        path: 'manifest.llm_router.base_url',
        message: 'Demo peer manifest llm_router.base_url must use a .invalid placeholder host.',
      });
      checks.push({
        id: 'router-placeholder',
        label: 'Non-routing placeholder llm_router',
        status: 'fail',
        detail: `Expected a .invalid placeholder router URL, received "${baseUrl || '(missing)'}".`,
      });
    }
  }

  // Optional links.json consistency check.
  if (input.links !== undefined && manifestResult.ok && primaryNetwork !== undefined) {
    const linkErrors: ValidationError[] = [];
    const parsedLinks = validateLinksShape(input.links, linkErrors);
    if (linkErrors.length > 0 || parsedLinks === undefined) {
      linkErrors.forEach((error) => errors.push(error));
      checks.push({
        id: 'links-consistency',
        label: 'Companion links.json consistency',
        status: 'fail',
        detail: linkErrors.map((e) => `${e.path}: ${e.message}`).join('; '),
      });
    } else {
      const exportEntry = parsedLinks.exports[0];
      const matchesPrimary =
        exportEntry !== undefined &&
        exportEntry.network === primaryNetwork.name &&
        exportEntry.front_man === primaryNetwork.front_man;
      const manifestExport = manifestResult.value.linking?.exports[0];
      const matchesManifest =
        manifestExport === undefined ||
        (manifestExport.network === exportEntry?.network &&
          manifestExport.front_man === exportEntry.front_man);
      if (matchesPrimary && matchesManifest) {
        checks.push({
          id: 'links-consistency',
          label: 'Companion links.json consistency',
          status: 'pass',
          detail: `links.json exports "${exportEntry.network}" matching manifest and network.`,
        });
      } else {
        errors.push({
          path: 'links.exports[0]',
          message: 'links.json export does not match the manifest primary network and front_man.',
        });
        checks.push({
          id: 'links-consistency',
          label: 'Companion links.json consistency',
          status: 'fail',
          detail: 'links.json export diverges from manifest primary network.',
        });
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    checks,
  };
}

/**
 * Contract verification: regenerate a node from `bundle.guidelines` and assert
 * that the serialized manifest, network definition, and optional links match
 * byte-for-byte.
 */
export function verifyNodeRegeneration(
  bundle: PublisherNodeBundle,
  config: PublisherNodeConfig,
): BundleCheckItem {
  const regenerated = generatePublisherNode(bundle.guidelines, config);
  if (!regenerated.ok) {
    return {
      id: 'regeneration-match',
      label: 'Deterministic regeneration from guidelines.json',
      status: 'fail',
      detail: regenerated.errors.map((e) => `${e.path}: ${e.message}`).join('; '),
    };
  }
  const expectedSerialized = serializePublisherNode(regenerated.value);
  const actualSerialized = serializePublisherNode(bundle);
  const manifestMatches =
    expectedSerialized['agent-manifest.json'] === actualSerialized['agent-manifest.json'];
  const networkMatches =
    expectedSerialized[bundle.files.networkFile] === actualSerialized[bundle.files.networkFile];
  const linksMatch =
    (expectedSerialized['links.json'] ?? null) === (actualSerialized['links.json'] ?? null);
  if (manifestMatches && networkMatches && linksMatch) {
    const comparedFiles =
      regenerated.value.files.linksFile !== undefined
        ? `agent-manifest.json, ${bundle.files.networkFile}, and links.json`
        : `agent-manifest.json and ${bundle.files.networkFile}`;
    return {
      id: 'regeneration-match',
      label: 'Deterministic regeneration from guidelines.json',
      status: 'pass',
      detail: `Regenerated serialized ${comparedFiles} match byte-for-byte.`,
    };
  }
  const drifted = [
    ...(!manifestMatches ? ['agent-manifest.json'] : []),
    ...(!networkMatches ? [bundle.files.networkFile] : []),
    ...(!linksMatch ? ['links.json'] : []),
  ];
  return {
    id: 'regeneration-match',
    label: 'Deterministic regeneration from guidelines.json',
    status: 'fail',
    detail: `Serialized drift detected in: ${drifted.join(', ')}.`,
  };
}

/** Serialize a generated bundle into pretty-printed, newline-terminated JSON files. */
export function serializePublisherNode(bundle: PublisherNodeBundle): SerializedPublisherNode {
  const out: Record<string, string> = {
    'agent-manifest.json': `${JSON.stringify(bundle.manifest, null, 2)}\n`,
    [bundle.files.networkFile]: `${JSON.stringify(bundle.network, null, 2)}\n`,
    'guidelines.json': `${JSON.stringify(bundle.guidelines, null, 2)}\n`,
  };
  if (bundle.links !== undefined) {
    out['links.json'] = `${JSON.stringify(bundle.links, null, 2)}\n`;
  }
  return out as SerializedPublisherNode;
}
