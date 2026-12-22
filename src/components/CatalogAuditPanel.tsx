/**
 * Catalog Evidence Freshness & Integrity Audit Panel + Reverification Workbench.
 *
 * Audits the active catalog (Real Publisher Catalog or Synthetic Demo Fixtures)
 * for verification-status distribution, freshness buckets, structured rights
 * normalization coverage, and concrete integrity findings — plus provides a
 * field-level Evidence Reverification Workbench with Safe Catalog Update
 * Proposal generation and a strictly local `guidelines.json` inspector.
 */

import { useCallback, useMemo, useState } from 'react';
import type { OpportunityCatalog } from '../domain/opportunity';
import type { BatchCheckableEntry } from '../batch/batchEvaluator';
import type { AuthorWorkAttributes } from '../eligibility/engine';
import {
  auditCatalogIntegrity,
  auditPastedGuidelinesJson,
  type AuditSeverity,
} from '../audit/catalogAuditor';
import {
  classifyRecordReverificationStage,
  freshnessBadgeClass,
  freshnessLabel,
  stageBadgeInfo,
  type CatalogUpdateProposal,
  type FieldReverificationDraft,
  type ReverifiableClaimField,
} from '../audit/reverification';
import { exportAuditDossier, type DossierFormat } from '../export/dossierExporter';
import { ReverificationWorkbench } from './ReverificationWorkbench';

interface CatalogAuditPanelProps {
  readonly catalog: OpportunityCatalog;
  readonly entries: readonly BatchCheckableEntry[];
  readonly asOfIso: string;
  readonly author: AuthorWorkAttributes;
}

function severityBadgeClass(severity: AuditSeverity): string {
  if (severity === 'error') return 'badge badge--closed';
  if (severity === 'warning') return 'badge badge--unknown';
  return 'badge';
}

export function CatalogAuditPanel({
  catalog,
  entries,
  asOfIso,
  author,
}: CatalogAuditPanelProps): React.ReactElement {
  const [maxAgeInput, setMaxAgeInput] = useState('90');
  const [expiringWindowInput, setExpiringWindowInput] = useState('14');
  const [onlyNeedsReverification, setOnlyNeedsReverification] = useState(false);
  const [selectedOpportunityId, setSelectedOpportunityId] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<readonly FieldReverificationDraft[]>([]);
  const [validatedProposal, setValidatedProposal] = useState<CatalogUpdateProposal | null>(null);
  const [exportFormat, setExportFormat] = useState<DossierFormat | null>(null);
  const [pastedJson, setPastedJson] = useState('');

  const parsedMaxAge = Number.parseInt(maxAgeInput, 10);
  const maxAgeDays = Number.isInteger(parsedMaxAge) && parsedMaxAge >= 0 ? parsedMaxAge : 90;
  const parsedWindow = Number.parseInt(expiringWindowInput, 10);
  const expiringWindowDays =
    Number.isInteger(parsedWindow) && parsedWindow >= 0 ? parsedWindow : 14;

  const auditResult = useMemo(
    () =>
      auditCatalogIntegrity({
        catalog,
        entries,
        asOf: asOfIso,
        maxEvidenceAgeDays: maxAgeDays,
        expiringSoonWindowDays: expiringWindowDays,
      }),
    [catalog, entries, asOfIso, maxAgeDays, expiringWindowDays],
  );

  const exported = useMemo(() => {
    if (exportFormat === null || !auditResult.ok) return null;
    return exportAuditDossier(auditResult.value, exportFormat);
  }, [exportFormat, auditResult]);

  const pastedAudit = useMemo(() => {
    if (pastedJson.trim() === '') return null;
    return auditPastedGuidelinesJson(pastedJson);
  }, [pastedJson]);

  const handleUpsertDraft = useCallback((nextDraft: FieldReverificationDraft) => {
    setDrafts((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.opportunityId === nextDraft.opportunityId &&
          item.claimField === nextDraft.claimField,
      );
      if (idx === -1) return [...prev, nextDraft];
      return prev.map((item, i) => (i === idx ? nextDraft : item));
    });
    setValidatedProposal(null);
  }, []);

  const handleRemoveDraft = useCallback(
    (opportunityId: string, claimField: ReverifiableClaimField) => {
      setDrafts((prev) =>
        prev.filter(
          (item) => !(item.opportunityId === opportunityId && item.claimField === claimField),
        ),
      );
      setValidatedProposal(null);
    },
    [],
  );

  const selectedEntry = useMemo(
    () =>
      selectedOpportunityId === null
        ? undefined
        : entries.find((entry) => entry.opportunity.id === selectedOpportunityId),
    [entries, selectedOpportunityId],
  );

  const selectedAuditRecord = useMemo(() => {
    if (!auditResult.ok || selectedOpportunityId === null) return undefined;
    return auditResult.value.records.find((rec) => rec.opportunityId === selectedOpportunityId);
  }, [auditResult, selectedOpportunityId]);

  const visibleRecords = useMemo(() => {
    if (!auditResult.ok) return [];
    if (!onlyNeedsReverification) return auditResult.value.records;
    return auditResult.value.records.filter(
      (rec) =>
        rec.verificationStatus !== 'verified' ||
        rec.freshness === 'expired' ||
        rec.freshness === 'future_invalid',
    );
  }, [auditResult, onlyNeedsReverification]);

  return (
    <section
      className="panel"
      aria-label="Catalog evidence freshness and integrity audit"
      data-testid="audit-panel"
    >
      <header className="panel__header">
        <div>
          <h2>Catalog Evidence Freshness &amp; Reverification Audit</h2>
          <p className="panel__subtitle">
            Deterministic provenance inspection and field-level reverification for the active
            catalog ({catalog.provenance.kind}). Freshness and verification status are tracked as
            independent dimensions.
          </p>
        </div>
      </header>

      <div className="form-grid">
        <label className="field">
          <span>Max evidence age (days)</span>
          <input
            type="number"
            min={0}
            value={maxAgeInput}
            onChange={(e) => setMaxAgeInput(e.target.value)}
            data-testid="audit-max-age"
          />
        </label>
        <label className="field">
          <span>Expiring-soon window (days)</span>
          <input
            type="number"
            min={0}
            value={expiringWindowInput}
            onChange={(e) => setExpiringWindowInput(e.target.value)}
            data-testid="audit-expiring-window"
          />
        </label>
      </div>

      {!auditResult.ok ? (
        <div className="app__error" role="alert">
          {auditResult.errors.map((err) => (
            <p key={`${err.path}-${err.message}`}>
              {err.path}: {err.message}
            </p>
          ))}
        </div>
      ) : (
        <>
          <div className="metric-strip" data-testid="audit-summary-strip">
            <div className="metric-card">
              <span className="metric-card__label">Verification</span>
              <strong className="metric-card__value" data-testid="audit-verification-counts">
                {auditResult.value.summary.verifiedCount} verified ·{' '}
                {auditResult.value.summary.needsReviewCount} needs review ·{' '}
                {auditResult.value.summary.staleCount} stale ·{' '}
                {auditResult.value.summary.disputedCount} disputed
              </strong>
            </div>
            <div className="metric-card">
              <span className="metric-card__label">Freshness</span>
              <strong className="metric-card__value" data-testid="audit-freshness-counts">
                {auditResult.value.summary.freshCount} fresh ·{' '}
                {auditResult.value.summary.expiringSoonCount} expiring ·{' '}
                {auditResult.value.summary.expiredCount} expired ·{' '}
                {auditResult.value.summary.futureInvalidCount} future invalid
              </strong>
            </div>
            <div className="metric-card">
              <span className="metric-card__label">Structured Verified Rights</span>
              <strong className="metric-card__value" data-testid="audit-rights-counts">
                {auditResult.value.summary.structuredVerifiedRightsCount} /{' '}
                {auditResult.value.summary.totalOpportunities}
              </strong>
            </div>
            <div className="metric-card">
              <span className="metric-card__label">Integrity Errors</span>
              <strong className="metric-card__value" data-testid="audit-error-count">
                {auditResult.value.summary.errorCount}
              </strong>
            </div>
          </div>

          <div className="batch-filters">
            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={onlyNeedsReverification}
                onChange={(e) => setOnlyNeedsReverification(e.target.checked)}
                data-testid="audit-filter-needs-reverification"
              />
              <span>Only show records needing reverification</span>
            </label>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExportFormat('markdown')}
              data-testid="audit-export-md"
            >
              Export Audit Markdown
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExportFormat('csv')}
            >
              Export Audit CSV
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExportFormat('json')}
            >
              Export Audit JSON
            </button>
            {exported !== null && (
              <button
                type="button"
                className="btn btn--secondary"
                onClick={() => setExportFormat(null)}
              >
                Hide export
              </button>
            )}
          </div>

          {exported !== null && (
            <pre className="artifact-preview" data-testid="audit-export-preview">
              {exported.content}
            </pre>
          )}

          <div className="table-scroll">
            <table className="data-table" data-testid="audit-records-table">
              <thead>
                <tr>
                  <th>Publisher</th>
                  <th>Verification</th>
                  <th>Freshness</th>
                  <th>Lifecycle Stage</th>
                  <th>Age (days)</th>
                  <th>Structured Rights</th>
                  <th>Findings</th>
                  <th>Reverify</th>
                </tr>
              </thead>
              <tbody>
                {visibleRecords.map((rec) => {
                  const recDrafts = drafts.filter((d) => d.opportunityId === rec.opportunityId);
                  const stage = classifyRecordReverificationStage(
                    rec,
                    recDrafts,
                    validatedProposal,
                  );
                  const badge = stageBadgeInfo(stage);
                  const isSelected = selectedOpportunityId === rec.opportunityId;
                  return (
                    <tr key={rec.opportunityId} data-testid={`audit-row-${rec.opportunityId}`}>
                      <td>
                        <strong>{rec.publisher}</strong>
                        <div className="table-subtext">{rec.opportunityId}</div>
                      </td>
                      <td>
                        <span className="badge">{rec.verificationStatus}</span>
                      </td>
                      <td>
                        <span className={freshnessBadgeClass(rec.freshness)}>
                          {freshnessLabel(rec.freshness)}
                        </span>
                      </td>
                      <td>
                        <span className={badge.className}>{badge.label}</span>
                      </td>
                      <td>{rec.oldestEvidenceAgeDays ?? 'unknown'}</td>
                      <td>{rec.hasStructuredVerifiedRights ? 'Yes' : 'No (unknown)'}</td>
                      <td>
                        {rec.findings.length === 0 ? (
                          'None'
                        ) : (
                          <ul className="mini-rule-list">
                            {rec.findings.map((finding, idx) => (
                              <li key={`${finding.code}-${idx}`}>
                                <span className={severityBadgeClass(finding.severity)}>
                                  {finding.severity}
                                </span>{' '}
                                {finding.message}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="btn btn--secondary"
                          onClick={() =>
                            setSelectedOpportunityId(isSelected ? null : rec.opportunityId)
                          }
                          data-testid={`audit-reverify-${rec.opportunityId}`}
                        >
                          {isSelected ? 'Close' : 'Reverify'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {selectedEntry !== undefined && selectedAuditRecord !== undefined && (
            <ReverificationWorkbench
              catalogKind={catalog.provenance.kind}
              entries={entries}
              selectedEntry={selectedEntry}
              auditRecord={selectedAuditRecord}
              asOfIso={asOfIso}
              maxEvidenceAgeDays={maxAgeDays}
              expiringSoonWindowDays={expiringWindowDays}
              author={author}
              drafts={drafts}
              onUpsertDraft={handleUpsertDraft}
              onRemoveDraft={handleRemoveDraft}
              validatedProposal={validatedProposal}
              onProposalGenerated={setValidatedProposal}
            />
          )}
        </>
      )}

      <div className="audit-inspector" data-testid="guidelines-json-inspector">
        <h3>Local guidelines.json Validator</h3>
        <p className="panel__subtitle">
          Paste any publisher-node <code>guidelines.json</code> or opportunity JSON to validate its
          schema and verification status locally in the browser.
        </p>
        <textarea
          rows={5}
          placeholder='{"id": "...", "publisher": "...", ...}'
          value={pastedJson}
          onChange={(e) => setPastedJson(e.target.value)}
          data-testid="audit-paste-json"
        />
        {pastedAudit !== null && !pastedAudit.ok && (
          <div className="app__error" role="alert" data-testid="audit-paste-error">
            {pastedAudit.errors.map((err, idx) => (
              <p key={`${err.path}-${idx}`}>
                {err.path}: {err.message}
              </p>
            ))}
          </div>
        )}
        {pastedAudit !== null && pastedAudit.ok && pastedAudit.summary !== undefined && (
          <div className="check-item" data-testid="audit-paste-success">
            <div>
              <strong>
                Valid opportunity: {pastedAudit.summary.publisher} — {pastedAudit.summary.title}
              </strong>
              <p>
                Status: {pastedAudit.summary.status} · Verification:{' '}
                {pastedAudit.summary.verificationStatus} · Evidence items:{' '}
                {pastedAudit.summary.evidenceCount}
              </p>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
