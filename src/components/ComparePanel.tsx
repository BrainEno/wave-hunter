/**
 * Side-by-Side Opportunity Comparator Panel.
 *
 * Compares 2 to 4 opportunities from the same provenance source (never mixing
 * real publisher records with synthetic demo fixtures), highlighting differing
 * attributes, verification warnings, normalized rights, and official sources,
 * with local-only Markdown/CSV/JSON export.
 */

import { useMemo, useState } from 'react';
import type { BatchCheckableEntry } from '../batch/batchEvaluator';
import type { AuthorWorkAttributes } from '../eligibility/engine';
import { formatAuthorProfileSummary } from '../batch/authorProfile';
import {
  compareOpportunities,
  MAX_COMPARE_ITEMS,
  MIN_COMPARE_ITEMS,
} from '../compare/opportunityComparator';
import { exportComparisonDossier, type DossierFormat } from '../export/dossierExporter';

interface ComparePanelProps {
  readonly entries: readonly BatchCheckableEntry[];
  readonly selectedIds: readonly string[];
  readonly onToggleId: (id: string) => void;
  readonly onClearSelection: () => void;
  readonly asOfIso: string;
  readonly author: AuthorWorkAttributes;
  readonly maxEvidenceAgeDays: number;
  readonly onEditAuthorProfile: () => void;
}

export function ComparePanel({
  entries,
  selectedIds,
  onToggleId,
  onClearSelection,
  asOfIso,
  author,
  maxEvidenceAgeDays,
  onEditAuthorProfile,
}: ComparePanelProps): React.ReactElement {
  const [onlyDifferences, setOnlyDifferences] = useState(false);
  const [exportFormat, setExportFormat] = useState<DossierFormat | null>(null);

  const selectedEntries = useMemo(
    () =>
      selectedIds
        .map((id) => entries.find((entry) => entry.opportunity.id === id))
        .filter((entry): entry is BatchCheckableEntry => entry !== undefined),
    [entries, selectedIds],
  );

  const profileSummary = useMemo(
    () => formatAuthorProfileSummary(author, maxEvidenceAgeDays),
    [author, maxEvidenceAgeDays],
  );

  const comparison = useMemo(() => {
    if (selectedEntries.length < MIN_COMPARE_ITEMS) return null;
    return compareOpportunities({
      entries: selectedEntries,
      asOf: asOfIso,
      maxEvidenceAgeDays,
      author,
    });
  }, [selectedEntries, asOfIso, maxEvidenceAgeDays, author]);

  const exported = useMemo(() => {
    if (exportFormat === null || comparison === null || !comparison.ok) return null;
    return exportComparisonDossier(comparison.value, exportFormat);
  }, [exportFormat, comparison]);

  return (
    <section
      className="panel"
      aria-label="Side-by-side opportunity comparator"
      data-testid="compare-panel"
    >
      <header className="panel__header">
        <div>
          <h2>Side-by-Side Opportunity Comparator</h2>
          <p className="panel__subtitle">
            Select {MIN_COMPARE_ITEMS} to {MAX_COMPARE_ITEMS} opportunities from the active catalog
            source to compare verified rules, fees, deadlines, rights, and uncertainty warnings.
          </p>
        </div>
        <div className="panel__actions">
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onEditAuthorProfile}
            data-testid="compare-edit-profile"
          >
            Edit shared author profile
          </button>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={onClearSelection}
            disabled={selectedIds.length === 0}
          >
            Clear selection ({selectedIds.length})
          </button>
        </div>
      </header>

      <div className="compare-profile-strip" data-testid="compare-author-profile">
        <div className="compare-profile-strip__title">
          <strong>Active Author Profile (shared with Batch Screener):</strong> Eligibility Verdict
          below evaluates every selected publication against these explicit parameters.
        </div>
        <dl className="compare-profile-strip__grid">
          {profileSummary.map((item) => (
            <div key={item.label} className="compare-profile-strip__item">
              <dt>{item.label}</dt>
              <dd>{item.value}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div className="compare-picker" data-testid="compare-picker">
        {entries.map((entry) => {
          const checked = selectedIds.includes(entry.opportunity.id);
          return (
            <label
              key={entry.opportunity.id}
              className={`checkbox-pill ${checked ? 'checkbox-pill--active' : ''}`}
            >
              <input
                type="checkbox"
                checked={checked}
                disabled={!checked && selectedIds.length >= MAX_COMPARE_ITEMS}
                onChange={() => onToggleId(entry.opportunity.id)}
                data-testid={`compare-pill-${entry.opportunity.id}`}
              />
              <span>
                {entry.opportunity.publisher} ({entry.opportunity.verificationStatus})
              </span>
            </label>
          );
        })}
      </div>

      {selectedEntries.length < MIN_COMPARE_ITEMS && (
        <p className="app__empty" data-testid="compare-empty">
          Select at least {MIN_COMPARE_ITEMS} opportunities above (or from the Batch Screener) to
          build a side-by-side comparison table.
        </p>
      )}

      {comparison !== null && !comparison.ok && (
        <div className="app__error" role="alert">
          {comparison.errors.map((err) => (
            <p key={`${err.path}-${err.message}`}>
              {err.path}: {err.message}
            </p>
          ))}
        </div>
      )}

      {comparison !== null && comparison.ok && (
        <>
          <div className="batch-filters">
            <label className="checkbox-pill">
              <input
                type="checkbox"
                checked={onlyDifferences}
                onChange={(e) => setOnlyDifferences(e.target.checked)}
                data-testid="compare-only-diffs"
              />
              <span>
                Only show differing rows ({comparison.value.differingRowCount} differing ·{' '}
                {comparison.value.sharedRowCount} shared)
              </span>
            </label>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExportFormat('markdown')}
              data-testid="compare-export-md"
            >
              Export Markdown
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => setExportFormat('json')}
              data-testid="compare-export-json"
            >
              Export JSON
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
            <pre className="artifact-preview" data-testid="compare-export-preview">
              {exported.content}
            </pre>
          )}

          <div className="table-scroll">
            <table className="data-table" data-testid="compare-table">
              <thead>
                <tr>
                  <th>Attribute</th>
                  {comparison.value.columns.map((col) => (
                    <th key={col.opportunityId}>
                      <div>{col.publisher}</div>
                      <div className="table-subtext">
                        <a
                          href={col.officialSubmissionUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          Official guidelines
                        </a>
                      </div>
                      {col.warnings.length > 0 && (
                        <div className="table-warning">
                          {col.warnings.length} warning{col.warnings.length === 1 ? '' : 's'}
                        </div>
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {comparison.value.rows
                  .filter((row) => !onlyDifferences || row.hasDifferences)
                  .map((row) => (
                    <tr
                      key={row.fieldId}
                      className={row.hasDifferences ? 'compare-row--diff' : ''}
                      data-testid={`compare-row-${row.fieldId}`}
                    >
                      <td>
                        <strong>{row.label}</strong>
                        {row.hasDifferences && <span className="badge badge--diff">Differs</span>}
                      </td>
                      {row.cells.map((cell) => (
                        <td key={cell.opportunityId}>
                          <div>{cell.displayValue}</div>
                          {cell.warning !== null && (
                            <div className="table-warning">{cell.warning}</div>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
