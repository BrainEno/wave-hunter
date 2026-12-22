/**
 * Catalog Evidence Freshness & Integrity Audit Panel.
 *
 * Audits the active catalog (Real Publisher Catalog or Synthetic Demo Fixtures)
 * for verification-status distribution, freshness buckets, structured rights
 * normalization coverage, and concrete integrity findings — plus provides a
 * strictly local `guidelines.json` paste-and-audit inspector.
 */

import { useMemo, useState } from 'react';
import type { OpportunityCatalog } from '../domain/opportunity';
import type { BatchCheckableEntry } from '../batch/batchEvaluator';
import {
  auditCatalogIntegrity,
  auditPastedGuidelinesJson,
  type AuditSeverity,
} from '../audit/catalogAuditor';
import { exportAuditDossier, type DossierFormat } from '../export/dossierExporter';

interface CatalogAuditPanelProps {
  readonly catalog: OpportunityCatalog;
  readonly entries: readonly BatchCheckableEntry[];
  readonly asOfIso: string;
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
}: CatalogAuditPanelProps): React.ReactElement {
  const [maxAgeInput, setMaxAgeInput] = useState('90');
  const [expiringWindowInput, setExpiringWindowInput] = useState('14');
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

  return (
    <section
      className="panel"
      aria-label="Catalog evidence freshness and integrity audit"
      data-testid="audit-panel"
    >
      <header className="panel__header">
        <div>
          <h2>Catalog Evidence Freshness &amp; Integrity Audit</h2>
          <p className="panel__subtitle">
            Deterministic provenance inspection for the active catalog ({catalog.provenance.kind}).
            Verifies HTTPS sources, verbatim excerpts, freshness windows, and structured rights
            normalization.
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
                {auditResult.value.summary.expiredCount} expired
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

          <div className="artifact-tabs">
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
                  <th>Age (days)</th>
                  <th>Structured Rights</th>
                  <th>Findings</th>
                </tr>
              </thead>
              <tbody>
                {auditResult.value.records.map((rec) => (
                  <tr key={rec.opportunityId} data-testid={`audit-row-${rec.opportunityId}`}>
                    <td>
                      <strong>{rec.publisher}</strong>
                      <div className="table-subtext">{rec.opportunityId}</div>
                    </td>
                    <td>
                      <span className="badge">{rec.verificationStatus}</span>
                    </td>
                    <td>{rec.freshness}</td>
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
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
