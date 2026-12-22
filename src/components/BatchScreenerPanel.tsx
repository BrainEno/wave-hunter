/**
 * Batch Eligibility Screener Panel.
 *
 * Evaluates a single writer's work metadata against all entries in the active
 * catalog source (either all 25 Real Publisher Opportunities OR all 8
 * Synthetic Demo Fixtures — strictly separated). Supports filtering,
 * expandable rule-by-rule evidence inspection, sending up to 4 selections to
 * the side-by-side Comparator, and exporting metadata-only dossiers locally.
 */

import { useMemo, useState } from 'react';
import { GENRES, type Genre, type OpportunityStatus } from '../domain/opportunity';
import type { AuthorWorkAttributes, EligibilityDecision } from '../eligibility/engine';
import {
  evaluateBatchEligibility,
  type BatchCheckableEntry,
  type BatchDecisionFilter,
} from '../batch/batchEvaluator';
import { MAX_COMPARE_ITEMS } from '../compare/opportunityComparator';
import { exportBatchDossier, type DossierFormat } from '../export/dossierExporter';

interface BatchScreenerPanelProps {
  readonly entries: readonly BatchCheckableEntry[];
  readonly catalogLabel: string;
  readonly wordCount: number | null;
  readonly onWordCountChange: (value: number | null) => void;
  readonly asOfIso: string;
  readonly compareIds: readonly string[];
  readonly onToggleCompareId: (id: string) => void;
  readonly onOpenCompare: () => void;
  readonly onInspectSingle: (id: string) => void;
}

type TriBool = 'unknown' | 'true' | 'false';

function parseTriBool(value: TriBool): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

function decisionBadgeClass(decision: EligibilityDecision): string {
  if (decision === 'eligible') return 'badge badge--open';
  if (decision === 'ineligible') return 'badge badge--closed';
  return 'badge badge--unknown';
}

function decisionLabel(decision: EligibilityDecision): string {
  if (decision === 'eligible') return 'Eligible';
  if (decision === 'ineligible') return 'Ineligible';
  return 'Needs manual verification';
}

export function BatchScreenerPanel({
  entries,
  catalogLabel,
  wordCount,
  onWordCountChange,
  asOfIso,
  compareIds,
  onToggleCompareId,
  onOpenCompare,
  onInspectSingle,
}: BatchScreenerPanelProps): React.ReactElement {
  const [genre, setGenre] = useState<Genre>('fiction');
  const [language, setLanguage] = useState('en');
  const [published, setPublished] = useState<TriBool>('false');
  const [simultaneous, setSimultaneous] = useState<TriBool>('true');
  const [maxFeeAmount, setMaxFeeAmount] = useState('5');
  const [maxFeeCurrency, setMaxFeeCurrency] = useState('USD');
  const [aiUse, setAiUse] = useState<'none' | 'used' | 'unknown'>('none');
  const [rightsInput, setRightsInput] = useState('');
  const [maxEvidenceAgeDays, setMaxEvidenceAgeDays] = useState('90');

  const [decisionFilter, setDecisionFilter] = useState<BatchDecisionFilter>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | OpportunityStatus>('all');
  const [zeroFeeOnly, setZeroFeeOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [exportFormat, setExportFormat] = useState<DossierFormat | null>(null);

  const author = useMemo<AuthorWorkAttributes>(() => {
    const parsedFee = Number.parseFloat(maxFeeAmount);
    const feeBudget =
      Number.isFinite(parsedFee) && parsedFee >= 0 && /^[A-Za-z]{3}$/.test(maxFeeCurrency.trim())
        ? { amount: parsedFee, currency: maxFeeCurrency.trim().toUpperCase() }
        : null;
    const rights = rightsInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    return {
      genre,
      language: language.trim() || 'en',
      wordCount,
      published: parseTriBool(published),
      simultaneousSubmissionsAllowed: parseTriBool(simultaneous),
      maximumFee: feeBudget,
      aiUse,
      rightsConstraints: rights,
    };
  }, [
    genre,
    language,
    wordCount,
    published,
    simultaneous,
    maxFeeAmount,
    maxFeeCurrency,
    aiUse,
    rightsInput,
  ]);

  const parsedAge = Number.parseInt(maxEvidenceAgeDays, 10);
  const effectiveAge = Number.isInteger(parsedAge) && parsedAge >= 0 ? parsedAge : 90;

  const batchResult = useMemo(
    () =>
      evaluateBatchEligibility({
        author,
        entries,
        asOf: asOfIso,
        maxEvidenceAgeDays: effectiveAge,
        filters: {
          decision: decisionFilter,
          status: statusFilter,
          zeroFeeOnly,
          verifiedOnly,
          search: searchQuery,
        },
      }),
    [
      author,
      entries,
      asOfIso,
      effectiveAge,
      decisionFilter,
      statusFilter,
      zeroFeeOnly,
      verifiedOnly,
      searchQuery,
    ],
  );

  const exported = useMemo(() => {
    if (exportFormat === null || !batchResult.ok) return null;
    return exportBatchDossier(batchResult.value, exportFormat);
  }, [exportFormat, batchResult]);

  const handleDownloadExport = () => {
    if (exported === null) return;
    const blob = new Blob([exported.content], { type: exported.mimeType });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = exported.filename;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <section className="panel" aria-label="Batch eligibility screener" data-testid="batch-panel">
      <header className="panel__header">
        <div>
          <h2>Batch Eligibility Screener — {catalogLabel}</h2>
          <p className="panel__subtitle">
            Screens all {entries.length} opportunities in the active catalog source
            deterministically using only metadata (zero manuscript text). Unverified, stale, and
            disputed claims fail closed to unknown.
          </p>
        </div>
        <div className="panel__actions">
          <button
            type="button"
            className="btn btn--primary"
            disabled={compareIds.length < 2}
            onClick={onOpenCompare}
            data-testid="batch-open-compare"
          >
            Compare selected ({compareIds.length}/{MAX_COMPARE_ITEMS})
          </button>
        </div>
      </header>

      <div className="form-grid" data-testid="batch-work-form">
        <label className="field">
          <span>Genre</span>
          <select
            value={genre}
            onChange={(e) => setGenre(e.target.value as Genre)}
            data-testid="batch-genre"
          >
            {GENRES.map((g) => (
              <option key={g} value={g}>
                {g}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span>Language</span>
          <input
            type="text"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            data-testid="batch-language"
          />
        </label>

        <label className="field">
          <span>Word count</span>
          <input
            type="number"
            min={0}
            value={wordCount ?? ''}
            onChange={(e) => {
              const raw = e.target.value.trim();
              if (raw === '') onWordCountChange(null);
              else {
                const n = Number.parseInt(raw, 10);
                onWordCountChange(Number.isInteger(n) && n >= 0 ? n : null);
              }
            }}
            data-testid="batch-word-count"
          />
        </label>

        <label className="field">
          <span>Previously published?</span>
          <select value={published} onChange={(e) => setPublished(e.target.value as TriBool)}>
            <option value="false">No (unpublished)</option>
            <option value="true">Yes (reprint)</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>

        <label className="field">
          <span>Simultaneous submissions?</span>
          <select value={simultaneous} onChange={(e) => setSimultaneous(e.target.value as TriBool)}>
            <option value="true">Yes</option>
            <option value="false">No</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>

        <label className="field">
          <span>Max fee ({maxFeeCurrency})</span>
          <div className="inline-pair">
            <input
              type="number"
              min={0}
              step="0.5"
              value={maxFeeAmount}
              onChange={(e) => setMaxFeeAmount(e.target.value)}
              data-testid="batch-max-fee"
            />
            <input
              type="text"
              maxLength={3}
              value={maxFeeCurrency}
              onChange={(e) => setMaxFeeCurrency(e.target.value.toUpperCase())}
              aria-label="Currency code"
            />
          </div>
        </label>

        <label className="field">
          <span>AI assistance</span>
          <select
            value={aiUse}
            onChange={(e) => setAiUse(e.target.value as 'none' | 'used' | 'unknown')}
            data-testid="batch-ai-use"
          >
            <option value="none">None</option>
            <option value="used">Used</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>

        <label className="field">
          <span>Rights constraints (comma-separated)</span>
          <input
            type="text"
            placeholder="e.g. first-serial, audio-rights"
            value={rightsInput}
            onChange={(e) => setRightsInput(e.target.value)}
            data-testid="batch-rights"
          />
        </label>

        <label className="field">
          <span>Max evidence age (days)</span>
          <input
            type="number"
            min={0}
            value={maxEvidenceAgeDays}
            onChange={(e) => setMaxEvidenceAgeDays(e.target.value)}
          />
        </label>
      </div>

      {!batchResult.ok ? (
        <div className="app__error" role="alert">
          {batchResult.errors.map((err) => (
            <p key={`${err.path}-${err.message}`}>
              {err.path}: {err.message}
            </p>
          ))}
        </div>
      ) : (
        <>
          <div className="metric-strip" data-testid="batch-summary-strip">
            <div className="metric-card">
              <span className="metric-card__label">Evaluated</span>
              <strong className="metric-card__value">
                {batchResult.value.summary.totalEntries}
              </strong>
            </div>
            <div className="metric-card">
              <span className="metric-card__label">Eligible</span>
              <strong className="metric-card__value">
                {batchResult.value.summary.eligibleCount}
              </strong>
            </div>
            <div className="metric-card">
              <span className="metric-card__label">Needs manual check</span>
              <strong className="metric-card__value">
                {batchResult.value.summary.needsManualVerificationCount}
              </strong>
            </div>
            <div className="metric-card">
              <span className="metric-card__label">Ineligible</span>
              <strong className="metric-card__value">
                {batchResult.value.summary.ineligibleCount}
              </strong>
            </div>
            <div className="metric-card">
              <span className="metric-card__label">Zero fee</span>
              <strong className="metric-card__value">
                {batchResult.value.summary.zeroFeeCount}
              </strong>
            </div>
          </div>

          <div className="batch-filters" data-testid="batch-filters">
            <input
              type="search"
              placeholder="Filter by publisher, title, or genre…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              data-testid="batch-search"
            />
            <select
              value={decisionFilter}
              onChange={(e) => setDecisionFilter(e.target.value as BatchDecisionFilter)}
              aria-label="Filter by eligibility decision"
              data-testid="batch-filter-decision"
            >
              <option value="all">All decisions</option>
              <option value="eligible">Eligible</option>
              <option value="needs-manual-verification">Needs manual verification</option>
              <option value="ineligible">Ineligible</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | OpportunityStatus)}
              aria-label="Filter by submission status"
            >
              <option value="all">All statuses</option>
              <option value="open">Open</option>
              <option value="closed">Closed</option>
              <option value="unknown">Unknown</option>
            </select>
            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={zeroFeeOnly}
                onChange={(e) => setZeroFeeOnly(e.target.checked)}
                data-testid="batch-filter-zero-fee"
              />
              <span>Zero fee only</span>
            </label>
            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={verifiedOnly}
                onChange={(e) => setVerifiedOnly(e.target.checked)}
                data-testid="batch-filter-verified-only"
              />
              <span>Verified only</span>
            </label>
          </div>

          <div className="artifact-tabs" role="group" aria-label="Local dossier export">
            <span className="muted-label">Local export (no manuscript text):</span>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExportFormat('markdown')}
              data-testid="batch-export-md"
            >
              Markdown
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExportFormat('csv')}
              data-testid="batch-export-csv"
            >
              CSV
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExportFormat('json')}
              data-testid="batch-export-json"
            >
              JSON
            </button>
            {exported !== null && (
              <>
                <button
                  type="button"
                  className="btn btn--primary"
                  onClick={handleDownloadExport}
                  data-testid="batch-download-export"
                >
                  Download {exported.filename}
                </button>
                <button
                  type="button"
                  className="btn btn--secondary"
                  onClick={() => setExportFormat(null)}
                >
                  Hide preview
                </button>
              </>
            )}
          </div>

          {exported !== null && (
            <pre className="artifact-preview" data-testid="batch-export-preview">
              {exported.content}
            </pre>
          )}

          <p className="app__count" data-testid="batch-result-count">
            Showing {batchResult.value.items.length} of {batchResult.value.summary.totalEntries}{' '}
            opportunities
          </p>

          <div className="table-scroll">
            <table className="data-table" data-testid="batch-results-table">
              <thead>
                <tr>
                  <th>Compare</th>
                  <th>Opportunity</th>
                  <th>Verification</th>
                  <th>Status</th>
                  <th>Fee</th>
                  <th>Decision</th>
                  <th>Pass / Fail / Unknown</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {batchResult.value.items.map((item) => {
                  const isSelected = compareIds.includes(item.opportunity.id);
                  const isExpanded = expandedId === item.opportunity.id;
                  const feeText =
                    item.opportunity.fee.kind === 'known'
                      ? `${item.opportunity.fee.currency} ${item.opportunity.fee.amount.toFixed(2)}`
                      : 'Unknown';
                  return (
                    <tr key={item.opportunity.id} data-testid={`batch-row-${item.opportunity.id}`}>
                      <td>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={!isSelected && compareIds.length >= MAX_COMPARE_ITEMS}
                          onChange={() => onToggleCompareId(item.opportunity.id)}
                          aria-label={`Select ${item.opportunity.title} for comparison`}
                          data-testid={`compare-check-${item.opportunity.id}`}
                        />
                      </td>
                      <td>
                        <strong>{item.opportunity.publisher}</strong>
                        <div className="table-subtext">{item.opportunity.title}</div>
                      </td>
                      <td>
                        <span className="badge">{item.opportunity.verificationStatus}</span>
                      </td>
                      <td>{item.opportunity.status}</td>
                      <td>{feeText}</td>
                      <td>
                        <span className={decisionBadgeClass(item.report.decision)}>
                          {decisionLabel(item.report.decision)}
                        </span>
                      </td>
                      <td>
                        {item.passCount} / {item.failCount} / {item.unknownCount}
                      </td>
                      <td>
                        <div className="inline-actions">
                          <button
                            type="button"
                            className="btn btn--secondary"
                            onClick={() => setExpandedId(isExpanded ? null : item.opportunity.id)}
                          >
                            {isExpanded ? 'Hide rules' : 'Rules'}
                          </button>
                          <button
                            type="button"
                            className="btn btn--secondary"
                            onClick={() => onInspectSingle(item.opportunity.id)}
                          >
                            Open
                          </button>
                        </div>
                        {isExpanded && (
                          <ul className="mini-rule-list">
                            {item.report.rules.map((rule) => (
                              <li key={rule.ruleId}>
                                <code>{rule.ruleId}</code>: <strong>{rule.status}</strong> —{' '}
                                {rule.explanation}
                              </li>
                            ))}
                          </ul>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
