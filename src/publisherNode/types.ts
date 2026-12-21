/**
 * Contracts for the static publisher-node generator and cross-artifact
 * validator.
 *
 * A publisher node serves standard Open Agentic Web MVP Profile 0.2 artifacts
 * (`agent-manifest.json`, `<networkName>.network.json`, and optional
 * `links.json`) alongside WaveHunter's application-specific `guidelines.json`
 * data file. See docs/decisions/ADR-0008-static-publisher-nodes.md.
 *
 * All generated network definitions and manifests are derived deterministically
 * from the same validated `guidelines.json` record so the two cannot drift.
 */

import type { AgentManifest, AgentNetworkDefinition } from '../agent/agentNetwork';
import type { PeerGuidelinesPayload } from '../agent/peerResult';
import type { ValidationError } from '../domain/validation';

/** Optional link exported in a node's `links.json` companion artifact. */
export interface PublisherNodeLinkEntry {
  readonly network: string;
  readonly front_man: string;
  readonly aliases: readonly string[];
  readonly url: string;
  readonly label?: string;
}

/** Optional `links.json` static file published alongside a node manifest. */
export interface PublisherLinksFile {
  readonly protocol: 'nsdeploy-link/v1';
  readonly exports: readonly PublisherNodeLinkEntry[];
}

/** Deterministic generation options for a single static publisher node. */
export interface PublisherNodeConfig {
  /** Machine-readable network name (lowercase snake_case identifier). */
  readonly networkName: string;
  /** Front-agent name in the generated Neuro SAN network. */
  readonly frontAgentName: string;
  /** Short directory slug for publishing static fixtures. */
  readonly slug: string;
  /** Brand string displayed in `agent-manifest.json`. */
  readonly brand?: string;
  /** Model name recorded in `llm_config.model_name` (caller router still wins). */
  readonly modelName?: string;
  /** Execution step ceiling in the generated network definition. */
  readonly maxSteps?: number;
  /** Discovery tags published in `agent-manifest.json`. */
  readonly tags?: readonly string[];
  /** Explicit deny-listed origins for `peer_policy`. */
  readonly denyOrigins?: readonly string[];
  /** Optional peer note stored in `peer_policy.note`. */
  readonly policyNote?: string;
  /** Whether to emit an optional `links.json` companion artifact. */
  readonly includeLinksFile?: boolean;
  /**
   * Optional known response-time evidence in days (for demo scheduling only).
   * Must match a verified `responseTimeDays` entry when supplied.
   */
  readonly sampleQueries?: readonly string[];
}

/** File names emitted by the publisher-node generator. */
export interface PublisherNodeFileMap {
  readonly manifestFile: 'agent-manifest.json';
  readonly networkFile: string;
  readonly guidelinesFile: 'guidelines.json';
  readonly linksFile?: 'links.json';
}

/** A complete, validated bundle of static artifacts for one publisher node. */
export interface PublisherNodeBundle {
  readonly slug: string;
  readonly networkName: string;
  readonly frontAgentName: string;
  readonly files: PublisherNodeFileMap;
  readonly manifest: AgentManifest;
  readonly network: AgentNetworkDefinition;
  readonly guidelines: PeerGuidelinesPayload;
  readonly links?: PublisherLinksFile;
}

/** Result of validating an existing or generated publisher-node bundle. */
export interface BundleCheckItem {
  readonly id:
    | 'manifest-schema'
    | 'network-schema'
    | 'guidelines-schema'
    | 'front-agent-match'
    | 'description-binding'
    | 'embedded-guidelines-match'
    | 'fictional-safeguard'
    | 'links-consistency'
    | 'router-placeholder'
    | 'regeneration-match';
  readonly label: string;
  readonly status: 'pass' | 'fail';
  readonly detail: string;
}

/** Detailed validation outcome combining errors and individual contract checks. */
export interface PublisherNodeValidationReport {
  readonly ok: boolean;
  readonly errors: readonly ValidationError[];
  readonly checks: readonly BundleCheckItem[];
}

/** Serialized UTF-8 JSON strings ready to write to static hosting. */
export interface SerializedPublisherNode {
  readonly 'agent-manifest.json': string;
  readonly [fileName: string]: string;
}
