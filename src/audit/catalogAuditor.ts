/**
 * Deterministic Catalog Evidence Freshness & Integrity Auditor.
 *
 * Inspects a curated catalog (`realCatalog` or `demoCatalog`) or a pasted
 * publisher-node `guidelines.json` artifact against an explicit `asOf`
 * timestamp and `maxEvidenceAgeDays` window. Reports verification-status
 * counts, evidence freshness buckets, structured rights normalization
 * coverage, and concrete per-record integrity findings without fabricating
 * any missing values.
 */

import type { OpportunityCatalog } from '../domain/opportunity';
import { validateOpportunity } from '../domain/validation';
import type { BatchCheckableEntry } from '../batch/batchEvaluator';

export type FreshnessBucket = 'fresh' | 'expiring_soon' | 'expired' | 'future_invalid';
export type AuditSeverity = 'error' | 'warning' | 'info';

export interface AuditFinding {
  readonly opportunityId: string;
  readonly severity: AuditSeverity;
  readonly code:
    | 'non_https_url'
    | 'missing_excerpt'
    | 'needs_review_status'
    | 'stale_status'
    | 'disputed_status'
    | 'evidence_expired'
    | 'evidence_expiring_soon'
    | 'future_timestamp'
    | 'rights_unstructured'
    | 'rights_malformed'
    | 'language_excerpt_unverified'
    | 'unknown_fee'
    | 'unknown_deadline'
    | 'unknown_ai_policy';
  readonly message: string;
}

export interface OpportunityAuditRecord {
  readonly opportunityId: string;
  readonly publisher: string;
  readonly title: string;
  readonly verificationStatus: BatchCheckableEntry['opportunity']['verificationStatus'];
  readonly freshness: FreshnessBucket;
  readonly oldestEvidenceAgeDays: number | null;
  readonly evidenceItemCount: number;
  readonly hasStructuredVerifiedRights: boolean;
  readonly findingCount: number;
  readonly findings: readonly AuditFinding[];
}

export interface CatalogAuditSummary {
  readonly totalOpportunities: number;
  readonly verifiedCount: number;
  readonly needsReviewCount: number;
  readonly staleCount: number;
  readonly disputedCount: number;
  readonly freshCount: number;
  readonly expiringSoonCount: number;
  readonly expiredCount: number;
  readonly futureInvalidCount: number;
  readonly structuredVerifiedRightsCount: number;
  readonly unstructuredRightsCount: number;
  readonly errorCount: number;
  readonly warningCount: number;
  readonly infoCount: number;
}

export interface CatalogAuditReport {
  readonly catalogKind: OpportunityCatalog['provenance']['kind'];
  readonly asOf: string;
  readonly maxEvidenceAgeDays: number;
  readonly expiringSoonWindowDays: number;
  readonly summary: CatalogAuditSummary;
  readonly records: readonly OpportunityAuditRecord[];
  readonly findings: readonly AuditFinding[];
}

export interface CatalogAuditInput {
  readonly catalog: OpportunityCatalog;
  readonly entries: readonly BatchCheckableEntry[];
  readonly asOf: string;
  readonly maxEvidenceAgeDays: number;
  readonly expiringSoonWindowDays?: number;
}

export interface AuditError {
  readonly path: string;
  readonly message: string;
}

export type CatalogAuditResult =
  | { readonly ok: true; readonly value: CatalogAuditReport }
  | { readonly ok: false; readonly errors: readonly AuditError[] };

export interface GuidelinesJsonAuditResult {
  readonly ok: boolean;
  readonly errors: readonly AuditError[];
  readonly summary?: {
    readonly opportunityId: string;
    readonly publisher: string;
    readonly title: string;
    readonly verificationStatus: string;
    readonly status: string;
    readonly evidenceCount: number;
    readonly officialSubmissionUrl: string;
    readonly findings: readonly AuditFinding[];
  };
}

const MS_PER_DAY = 86_400_000;

function isValidIso(value: string): boolean {
  return !Number.isNaN(Date.parse(value)) && value.includes('T');
}

function classifyFreshness(
  ageDays: number | null,
  maxAgeDays: number,
  expiringWindowDays: number,
): FreshnessBucket {
  if (ageDays === null) return 'expired';
  if (ageDays < 0) return 'future_invalid';
  if (ageDays > maxAgeDays) return 'expired';
  if (maxAgeDays - ageDays <= expiringWindowDays) return 'expiring_soon';
  return 'fresh';
}

function isStructuredRightsValue(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record['summary'] === 'string' &&
    record['summary'].trim().length > 0 &&
    Array.isArray(record['unavailableRights']) &&
    record['unavailableRights'].length > 0 &&
    record['unavailableRights'].every((item) => typeof item === 'string' && item.trim() !== '')
  );
}

/**
 * Audit a validated catalog + its eligibility evidence entries for freshness,
 * verification integrity, rights normalization coverage, and policy gaps.
 */
export function auditCatalogIntegrity(input: CatalogAuditInput): CatalogAuditResult {
  const errors: AuditError[] = [];

  if (!isValidIso(input.asOf)) {
    errors.push({ path: 'asOf', message: 'Expected a valid ISO 8601 timestamp.' });
  }
  if (!Number.isInteger(input.maxEvidenceAgeDays) || input.maxEvidenceAgeDays < 0) {
    errors.push({
      path: 'maxEvidenceAgeDays',
      message: 'Expected a non-negative integer for maxEvidenceAgeDays.',
    });
  }
  const expiringSoonWindowDays = input.expiringSoonWindowDays ?? 14;
  if (!Number.isInteger(expiringSoonWindowDays) || expiringSoonWindowDays < 0) {
    errors.push({
      path: 'expiringSoonWindowDays',
      message: 'Expected a non-negative integer for expiringSoonWindowDays.',
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const asOfMs = Date.parse(input.asOf);
  const allFindings: AuditFinding[] = [];
  const records: OpportunityAuditRecord[] = [];

  let verifiedCount = 0;
  let needsReviewCount = 0;
  let staleCount = 0;
  let disputedCount = 0;
  let freshCount = 0;
  let expiringSoonCount = 0;
  let expiredCount = 0;
  let futureInvalidCount = 0;
  let structuredVerifiedRightsCount = 0;
  let unstructuredRightsCount = 0;

  for (const entry of input.entries) {
    const opp = entry.opportunity;
    const findings: AuditFinding[] = [];

    if (opp.verificationStatus === 'verified') verifiedCount += 1;
    else if (opp.verificationStatus === 'needs_review') {
      needsReviewCount += 1;
      findings.push({
        opportunityId: opp.id,
        severity: 'warning',
        code: 'needs_review_status',
        message: 'Record is marked needs_review; deterministic checks fail closed to unknown.',
      });
    } else if (opp.verificationStatus === 'stale') {
      staleCount += 1;
      findings.push({
        opportunityId: opp.id,
        severity: 'warning',
        code: 'stale_status',
        message: 'Record is marked stale and requires fresh official-source verification.',
      });
    } else if (opp.verificationStatus === 'disputed') {
      disputedCount += 1;
      findings.push({
        opportunityId: opp.id,
        severity: 'warning',
        code: 'disputed_status',
        message: 'Record has conflicting official claims preserved as disputed.',
      });
    }

    if (!opp.officialSubmissionUrl.startsWith('https://')) {
      findings.push({
        opportunityId: opp.id,
        severity: 'error',
        code: 'non_https_url',
        message: `Official submission URL must use HTTPS: ${opp.officialSubmissionUrl}`,
      });
    }

    let oldestAgeDays: number | null = null;
    let hasFutureTimestamp = false;

    for (const source of opp.evidence) {
      if (!source.sourceUrl.startsWith('https://')) {
        findings.push({
          opportunityId: opp.id,
          severity: 'error',
          code: 'non_https_url',
          message: `Evidence source ${source.sourceId} uses non-HTTPS URL.`,
        });
      }
      if (source.excerpt === undefined || source.excerpt.trim() === '') {
        findings.push({
          opportunityId: opp.id,
          severity: 'error',
          code: 'missing_excerpt',
          message: `Evidence source ${source.sourceId} is missing a verbatim excerpt.`,
        });
      }
      const verifiedAt = source.publishedOrUpdatedAt ?? source.retrievedAt;
      const ageDays = (asOfMs - Date.parse(verifiedAt)) / MS_PER_DAY;
      if (ageDays < 0) {
        hasFutureTimestamp = true;
      }
      if (oldestAgeDays === null || ageDays > oldestAgeDays) {
        oldestAgeDays = ageDays;
      }
    }

    const freshness: FreshnessBucket = hasFutureTimestamp
      ? 'future_invalid'
      : classifyFreshness(oldestAgeDays, input.maxEvidenceAgeDays, expiringSoonWindowDays);

    if (freshness === 'fresh') freshCount += 1;
    else if (freshness === 'expiring_soon') {
      expiringSoonCount += 1;
      findings.push({
        opportunityId: opp.id,
        severity: 'warning',
        code: 'evidence_expiring_soon',
        message: `Oldest evidence is ${Math.floor(oldestAgeDays ?? 0)} days old (within ${expiringSoonWindowDays}d of ${input.maxEvidenceAgeDays}d freshness limit).`,
      });
    } else if (freshness === 'expired') {
      expiredCount += 1;
      findings.push({
        opportunityId: opp.id,
        severity: 'warning',
        code: 'evidence_expired',
        message: `Oldest evidence (${Math.floor(oldestAgeDays ?? 0)} days) exceeds ${input.maxEvidenceAgeDays}-day freshness limit.`,
      });
    } else {
      futureInvalidCount += 1;
      findings.push({
        opportunityId: opp.id,
        severity: 'error',
        code: 'future_timestamp',
        message: 'Evidence verification timestamp is in the future relative to asOf.',
      });
    }

    const rightsEvidence = entry.eligibilityEvidence.filter((ev) => ev.field === 'rights');
    let hasStructuredVerifiedRights = false;
    for (const item of rightsEvidence) {
      if (!isStructuredRightsValue(item.value)) {
        findings.push({
          opportunityId: opp.id,
          severity: 'error',
          code: 'rights_malformed',
          message:
            'Rights evidence must carry non-empty structured { summary, unavailableRights }.',
        });
      } else if (item.verificationStatus === 'verified') {
        hasStructuredVerifiedRights = true;
      }
    }

    if (hasStructuredVerifiedRights) {
      structuredVerifiedRightsCount += 1;
    } else {
      unstructuredRightsCount += 1;
      findings.push({
        opportunityId: opp.id,
        severity: 'info',
        code: 'rights_unstructured',
        message:
          'No verified structured rights evidence; rights-conflict checks conservatively evaluate as unknown.',
      });
    }

    for (const langEv of entry.eligibilityEvidence.filter((ev) => ev.field === 'languages')) {
      if (!langEv.excerpt.toLowerCase().includes('english')) {
        findings.push({
          opportunityId: opp.id,
          severity: 'error',
          code: 'language_excerpt_unverified',
          message: 'Language claim excerpt does not explicitly mention English.',
        });
      }
    }

    if (opp.fee.kind === 'unknown') {
      findings.push({
        opportunityId: opp.id,
        severity: 'info',
        code: 'unknown_fee',
        message: 'Submission fee is unknown (never assumed free).',
      });
    }
    if (opp.deadline.kind === 'unknown') {
      findings.push({
        opportunityId: opp.id,
        severity: 'info',
        code: 'unknown_deadline',
        message: 'Closing deadline is unknown or cap-based.',
      });
    }
    if (opp.aiPolicy.status === 'unknown') {
      findings.push({
        opportunityId: opp.id,
        severity: 'info',
        code: 'unknown_ai_policy',
        message: 'AI-use policy is not stated in stored official excerpts.',
      });
    }

    allFindings.push(...findings);
    records.push({
      opportunityId: opp.id,
      publisher: opp.publisher,
      title: opp.title,
      verificationStatus: opp.verificationStatus,
      freshness,
      oldestEvidenceAgeDays: oldestAgeDays !== null ? Math.round(oldestAgeDays * 10) / 10 : null,
      evidenceItemCount: entry.eligibilityEvidence.length,
      hasStructuredVerifiedRights,
      findingCount: findings.length,
      findings,
    });
  }

  let errorCount = 0;
  let warningCount = 0;
  let infoCount = 0;
  for (const f of allFindings) {
    if (f.severity === 'error') errorCount += 1;
    else if (f.severity === 'warning') warningCount += 1;
    else infoCount += 1;
  }

  return {
    ok: true,
    value: {
      catalogKind: input.catalog.provenance.kind,
      asOf: input.asOf,
      maxEvidenceAgeDays: input.maxEvidenceAgeDays,
      expiringSoonWindowDays,
      summary: {
        totalOpportunities: input.entries.length,
        verifiedCount,
        needsReviewCount,
        staleCount,
        disputedCount,
        freshCount,
        expiringSoonCount,
        expiredCount,
        futureInvalidCount,
        structuredVerifiedRightsCount,
        unstructuredRightsCount,
        errorCount,
        warningCount,
        infoCount,
      },
      records,
      findings: allFindings,
    },
  };
}

/**
 * Safely parse and audit a pasted publisher-node `guidelines.json` payload
 * locally in the browser without any network calls.
 */
export function auditPastedGuidelinesJson(rawJson: string): GuidelinesJsonAuditResult {
  if (rawJson.trim() === '') {
    return {
      ok: false,
      errors: [{ path: 'json', message: 'Paste a guidelines.json document to inspect.' }],
    };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      errors: [{ path: 'json', message: 'Invalid JSON syntax.' }],
    };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      errors: [{ path: 'root', message: 'Expected a JSON object.' }],
    };
  }

  const root = parsed as Record<string, unknown>;
  const candidate = 'opportunity' in root ? root['opportunity'] : root;
  const validated = validateOpportunity(candidate);
  if (!validated.ok) {
    return {
      ok: false,
      errors: validated.errors.map((err) => ({ path: err.path, message: err.message })),
    };
  }

  const opp = validated.value;
  const findings: AuditFinding[] = [];
  if (opp.verificationStatus === 'needs_review') {
    findings.push({
      opportunityId: opp.id,
      severity: 'warning',
      code: 'needs_review_status',
      message: 'Opportunity is marked needs_review and will fail closed to unknown.',
    });
  } else if (opp.verificationStatus === 'stale') {
    findings.push({
      opportunityId: opp.id,
      severity: 'warning',
      code: 'stale_status',
      message: 'Opportunity is marked stale and requires re-verification.',
    });
  } else if (opp.verificationStatus === 'disputed') {
    findings.push({
      opportunityId: opp.id,
      severity: 'warning',
      code: 'disputed_status',
      message: 'Opportunity is marked disputed due to conflicting official statements.',
    });
  }
  if (opp.fee.kind === 'unknown') {
    findings.push({
      opportunityId: opp.id,
      severity: 'info',
      code: 'unknown_fee',
      message: 'Submission fee is unknown.',
    });
  }
  if (opp.deadline.kind === 'unknown') {
    findings.push({
      opportunityId: opp.id,
      severity: 'info',
      code: 'unknown_deadline',
      message: 'Submission deadline is unknown.',
    });
  }

  return {
    ok: true,
    errors: [],
    summary: {
      opportunityId: opp.id,
      publisher: opp.publisher,
      title: opp.title,
      verificationStatus: opp.verificationStatus,
      status: opp.status,
      evidenceCount: opp.evidence.length,
      officialSubmissionUrl: opp.officialSubmissionUrl,
      findings,
    },
  };
}
