/**
 * Domain contracts for WaveHunter's Live Federated Open Agentic Web (OAW)
 * Publisher Node Discovery layer.
 *
 * Every cross-origin fetch requires explicit user consent, pins the resolved
 * origin, validates `agent-manifest.json` and `guidelines.json` fail-closed,
 * and stamps SHA-256 provenance so live peer data is never confused with
 * locally curated real-publisher records.
 */

import type { Opportunity } from '../domain/opportunity';
import type { DemoCheckableEntry } from '../data/demoEvidence';
import type { PeerProvenance } from '../agent/security/peerProvenance';

export interface FederatedNodePreset {
  readonly id: string;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly originUrl: string;
  readonly networkName: string;
  readonly genreHint: string;
}

export interface ManifestCheckSummary {
  readonly ok: boolean;
  readonly manifestUrl: string;
  readonly networkNames: readonly string[];
  readonly protocolHint: string | null;
  readonly error?: string;
}

export interface FederatedOpportunityRecord {
  readonly nodeOrigin: string;
  readonly networkName: string;
  readonly opportunity: Opportunity;
  readonly checkable: DemoCheckableEntry;
  readonly provenance: PeerProvenance;
  readonly manifest: ManifestCheckSummary;
  readonly latencyMs: number;
  readonly synthetic: boolean;
}

export type FederatedNodeQueryResult =
  | {
      readonly ok: true;
      readonly record: FederatedOpportunityRecord;
    }
  | {
      readonly ok: false;
      readonly nodeOrigin: string;
      readonly latencyMs: number;
      readonly error: string;
    };
