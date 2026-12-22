/**
 * Field-Level Evidence Reverification Workbench & Safe Update Proposal Builder.
 *
 * Allows a human reviewer to inspect each of the 10 claim fields on a catalog
 * record, paste fresh verbatim official excerpts from HTTPS publisher pages,
 * validate lifecycle transitions locally in the browser (zero network calls),
 * preview deterministic Eligibility & Scheduler impact via the real core
 * engines, and export/import reviewable JSON Update Proposals without ever
 * mutating the static catalog.
 */

import { useMemo, useState } from 'react';
import type { OpportunityCatalog, SourceType, VerificationStatus } from '../domain/opportunity';
import { SOURCE_TYPES, VERIFICATION_STATUSES } from '../domain/opportunity';
import type { BatchCheckableEntry } from '../batch/batchEvaluator';
import { evaluateEligibility, type AuthorWorkAttributes } from '../eligibility/engine';
import { scheduleSubmissions } from '../scheduler/scheduler';
import type { OpportunityAuditRecord } from '../audit/catalogAuditor';
import {
  applyValidatedProposalToEntries,
  buildCatalogUpdateProposal,
  classifyRecordReverificationStage,
  freshnessBadgeClass,
  freshnessLabel,
  inspectOpportunityFieldStates,
  parseAndValidateUpdateProposalJson,
  serializeUpdateProposalJson,
  stageBadgeInfo,
  validateEvidenceTransition,
  type CatalogUpdateProposal,
  type FieldReverificationDraft,
  type OpportunityFieldAuditState,
  type ProposalAction,
  type ReverifiableClaimField,
} from '../audit/reverification';

interface ReverificationWorkbenchProps {
  readonly catalogKind: OpportunityCatalog['provenance']['kind'];
  readonly entries: readonly BatchCheckableEntry[];
  readonly selectedEntry: BatchCheckableEntry;
  readonly auditRecord: OpportunityAuditRecord;
  readonly asOfIso: string;
  readonly maxEvidenceAgeDays: number;
  readonly expiringSoonWindowDays: number;
  readonly author: AuthorWorkAttributes;
  readonly drafts: readonly FieldReverificationDraft[];
  readonly onUpsertDraft: (draft: FieldReverificationDraft) => void;
  readonly onRemoveDraft: (opportunityId: string, claimField: ReverifiableClaimField) => void;
  readonly validatedProposal: CatalogUpdateProposal | null;
  readonly onProposalGenerated: (proposal: CatalogUpdateProposal | null) => void;
}

function defaultActionForField(field: OpportunityFieldAuditState): ProposalAction {
  return field.verificationStatus === 'missing' ? 'add' : 'replace';
}

export function ReverificationWorkbench({
  catalogKind,
  entries,
  selectedEntry,
  auditRecord,
  asOfIso,
  maxEvidenceAgeDays,
  expiringSoonWindowDays,
  author,
  drafts,
  onUpsertDraft,
  onRemoveDraft,
  validatedProposal,
  onProposalGenerated,
}: ReverificationWorkbenchProps): React.ReactElement {
  const [editingField, setEditingField] = useState<ReverifiableClaimField | null>(null);
  const [proposalErrors, setProposalErrors] = useState<readonly string[]>([]);
  const [importJson, setImportJson] = useState('');

  const fieldStates = useMemo(
    () =>
      inspectOpportunityFieldStates(
        selectedEntry,
        asOfIso,
        maxEvidenceAgeDays,
        expiringSoonWindowDays,
      ),
    [selectedEntry, asOfIso, maxEvidenceAgeDays, expiringSoonWindowDays],
  );

  const recordDrafts = useMemo(
    () => drafts.filter((draft) => draft.opportunityId === selectedEntry.opportunity.id),
    [drafts, selectedEntry.opportunity.id],
  );

  const recordStage = useMemo(
    () => classifyRecordReverificationStage(auditRecord, recordDrafts, validatedProposal),
    [auditRecord, recordDrafts, validatedProposal],
  );

  const openFieldEditor = (field: OpportunityFieldAuditState) => {
    const existing = recordDrafts.find((d) => d.claimField === field.claimField);
    if (existing === undefined) {
      onUpsertDraft({
        opportunityId: selectedEntry.opportunity.id,
        claimField: field.claimField,
        action: defaultActionForField(field),
        sourceUrl: field.sourceUrl ?? selectedEntry.opportunity.officialSubmissionUrl,
        excerpt: '',
        sourceType: field.sourceType ?? 'official_guidelines',
        verifiedAt: asOfIso,
        targetStatus: 'verified',
        reason: '',
        conflictResolutionNote: '',
        confirmedByUser: false,
      });
    }
    setEditingField(field.claimField);
  };

  const activeFieldState = useMemo(
    () => fieldStates.find((f) => f.claimField === editingField) ?? null,
    [fieldStates, editingField],
  );

  const activeDraft = useMemo(
    () => recordDrafts.find((d) => d.claimField === editingField) ?? null,
    [recordDrafts, editingField],
  );

  const activeTransitionCheck = useMemo(() => {
    if (activeFieldState === null || activeDraft === null) return null;
    return validateEvidenceTransition({
      previousStatus: activeFieldState.verificationStatus,
      proposedStatus: activeDraft.targetStatus,
      action: activeDraft.action,
      claimField: activeDraft.claimField,
      sourceUrl: activeDraft.sourceUrl,
      excerpt: activeDraft.excerpt,
      sourceType: activeDraft.sourceType,
      verifiedAt: activeDraft.verifiedAt,
      asOf: asOfIso,
      reason: activeDraft.reason,
      conflictResolutionNote: activeDraft.conflictResolutionNote,
      confirmedByUser: activeDraft.confirmedByUser,
    });
  }, [activeFieldState, activeDraft, asOfIso]);

  const handleGenerateProposal = () => {
    const result = buildCatalogUpdateProposal({
      catalogKind,
      entries,
      drafts,
      asOf: asOfIso,
      maxEvidenceAgeDays,
    });
    if (!result.ok) {
      setProposalErrors(result.errors.map((err) => `${err.path}: ${err.message}`));
      onProposalGenerated(null);
      return;
    }
    setProposalErrors([]);
    onProposalGenerated(result.value);
  };

  const proposalJsonText = useMemo(() => {
    if (validatedProposal === null) return null;
    return serializeUpdateProposalJson(validatedProposal);
  }, [validatedProposal]);

  const importedProposalResult = useMemo(() => {
    if (importJson.trim() === '') return null;
    return parseAndValidateUpdateProposalJson(importJson, entries, asOfIso, maxEvidenceAgeDays);
  }, [importJson, entries, asOfIso, maxEvidenceAgeDays]);

  // Real core engine preview: compare static catalog entry vs in-memory proposal preview.
  const enginePreview = useMemo(() => {
    const staticElig = evaluateEligibility({
      opportunity: selectedEntry.opportunity,
      author,
      evidence: selectedEntry.eligibilityEvidence,
      asOf: asOfIso,
      maxEvidenceAgeDays,
    });

    const schedulerBudget = author.maximumFee ?? { amount: 25, currency: 'USD' };
    const staticSched = scheduleSubmissions({
      work: {
        wordCount: author.wordCount,
        simultaneousSubmissionsAllowed: author.simultaneousSubmissionsAllowed,
        budget: schedulerBudget,
      },
      opportunities: [selectedEntry.opportunity],
      evidence: selectedEntry.schedulerEvidence ?? [],
      asOf: asOfIso,
      maxEvidenceAgeDays,
    });

    if (validatedProposal === null) {
      return { staticElig, staticSched, previewElig: null, previewSched: null };
    }

    const previewEntries = applyValidatedProposalToEntries(entries, validatedProposal);
    const previewEntry = previewEntries.find(
      (item) => item.opportunity.id === selectedEntry.opportunity.id,
    );
    if (previewEntry === undefined) {
      return { staticElig, staticSched, previewElig: null, previewSched: null };
    }

    const previewElig = evaluateEligibility({
      opportunity: previewEntry.opportunity,
      author,
      evidence: previewEntry.eligibilityEvidence,
      asOf: asOfIso,
      maxEvidenceAgeDays,
    });

    const previewSched = scheduleSubmissions({
      work: {
        wordCount: author.wordCount,
        simultaneousSubmissionsAllowed: author.simultaneousSubmissionsAllowed,
        budget: schedulerBudget,
      },
      opportunities: [previewEntry.opportunity],
      evidence: previewEntry.schedulerEvidence ?? [],
      asOf: asOfIso,
      maxEvidenceAgeDays,
    });

    return { staticElig, staticSched, previewElig, previewSched };
  }, [selectedEntry, author, asOfIso, maxEvidenceAgeDays, entries, validatedProposal]);

  const stageInfo = stageBadgeInfo(recordStage);

  return (
    <section
      className="reverify-workbench"
      aria-label="Field-level evidence reverification workbench"
      data-testid="reverification-workbench"
    >
      <header className="reverify-header">
        <div>
          <h3>
            Reverification Workbench: {selectedEntry.opportunity.publisher} —{' '}
            {selectedEntry.opportunity.title}
          </h3>
          <p className="panel__subtitle">
            Record ID: <code>{selectedEntry.opportunity.id}</code> · Original official page:{' '}
            <a
              href={selectedEntry.opportunity.officialSubmissionUrl}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="reverify-original-url"
            >
              {selectedEntry.opportunity.officialSubmissionUrl}
            </a>
          </p>
        </div>
        <div className="reverify-badges" data-testid="reverify-stage-badges">
          <span className="badge">{selectedEntry.opportunity.verificationStatus}</span>
          <span className={freshnessBadgeClass(auditRecord.freshness)}>
            {freshnessLabel(auditRecord.freshness)}
          </span>
          <span className={stageInfo.className} data-testid="reverify-record-stage">
            {stageInfo.label}
          </span>
        </div>
      </header>

      <div className="reverify-notice" role="note">
        <strong>Local-Only &amp; Fail-Closed:</strong> Re-opening or inspecting a record never
        auto-restores <code>verified</code>. Updating one field never restores unrelated fields. All
        pasted excerpts remain strictly in your browser; generating a proposal never modifies the
        static catalog automatically.
      </div>

      <div className="table-scroll">
        <table className="data-table" data-testid="reverify-fields-table">
          <thead>
            <tr>
              <th>Claim Field</th>
              <th>Verification</th>
              <th>Freshness</th>
              <th>Original Evidence &amp; Timestamps</th>
              <th>Draft / Proposal State</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {fieldStates.map((field) => {
              const draft = recordDrafts.find((d) => d.claimField === field.claimField);
              const inProposal = validatedProposal?.changes.find(
                (c) =>
                  c.opportunityId === selectedEntry.opportunity.id &&
                  c.claimField === field.claimField,
              );
              return (
                <tr key={field.claimField} data-testid={`reverify-field-row-${field.claimField}`}>
                  <td>
                    <strong>{field.claimField}</strong>
                    <div className="table-subtext">
                      Engine:{' '}
                      {field.effectiveDeterministicState === 'usable'
                        ? 'Usable'
                        : 'Unknown (fail-closed)'}
                    </div>
                  </td>
                  <td>
                    <span className="badge">{field.verificationStatus}</span>
                  </td>
                  <td>
                    <span className={freshnessBadgeClass(field.freshness)}>
                      {freshnessLabel(field.freshness)}
                    </span>
                    <div className="table-subtext">
                      {field.ageDays !== null ? `${field.ageDays}d old` : 'No timestamp'}
                    </div>
                  </td>
                  <td>
                    {field.sourceUrl !== null ? (
                      <div className="table-subtext">
                        URL:{' '}
                        <a href={field.sourceUrl} target="_blank" rel="noopener noreferrer">
                          {field.sourceUrl}
                        </a>
                      </div>
                    ) : (
                      <div className="table-subtext">URL: none</div>
                    )}
                    <div className="table-subtext">
                      Excerpt: {field.excerpt ?? 'None stored (unknown)'}
                    </div>
                    <div className="table-subtext">
                      retrievedAt: {field.retrievedAt ?? 'unknown'} · verifiedAt:{' '}
                      {field.verifiedAt ?? 'unknown'}
                    </div>
                  </td>
                  <td>
                    {inProposal !== undefined ? (
                      <span className="badge badge--diff">
                        Reverified Proposal ({inProposal.action} → {inProposal.proposedStatus})
                      </span>
                    ) : draft !== undefined ? (
                      <span className="badge badge--unknown">
                        Reverification Draft ({draft.confirmedByUser ? 'Confirmed' : 'Unconfirmed'})
                      </span>
                    ) : field.needsReverification ? (
                      <span className="badge badge--closed">Needs Reverification</span>
                    ) : (
                      <span className="badge badge--open">Fresh</span>
                    )}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      onClick={() => openFieldEditor(field)}
                      data-testid={`reverify-edit-${field.claimField}`}
                    >
                      {draft !== undefined ? 'Edit Draft' : 'Reverify Field'}
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {activeFieldState !== null && activeDraft !== null && (
        <div className="reverify-editor" data-testid="reverify-field-editor">
          <div className="reverify-editor__header">
            <h4>
              Field Reverification Draft: <code>{activeFieldState.claimField}</code>{' '}
              <span className="badge badge--unknown">Reverification Draft</span>
            </h4>
            <button
              type="button"
              className="btn btn--secondary"
              onClick={() => {
                onRemoveDraft(selectedEntry.opportunity.id, activeFieldState.claimField);
                setEditingField(null);
              }}
              data-testid="reverify-discard-field"
            >
              Discard Field Draft
            </button>
          </div>

          <div className="form-grid">
            <label className="field">
              <span>Proposal action</span>
              <select
                value={activeDraft.action}
                onChange={(e) =>
                  onUpsertDraft({ ...activeDraft, action: e.target.value as ProposalAction })
                }
                data-testid={`reverify-action-${activeFieldState.claimField}`}
              >
                <option value="replace">replace (update existing evidence)</option>
                <option value="add">add (new evidence for missing field)</option>
                <option value="revoke">revoke (invalidate old evidence)</option>
              </select>
            </label>

            <label className="field">
              <span>Target verification status</span>
              <select
                value={activeDraft.targetStatus}
                onChange={(e) =>
                  onUpsertDraft({
                    ...activeDraft,
                    targetStatus: e.target.value as VerificationStatus,
                  })
                }
                data-testid={`reverify-status-${activeFieldState.claimField}`}
              >
                {VERIFICATION_STATUSES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Official source type</span>
              <select
                value={activeDraft.sourceType}
                onChange={(e) =>
                  onUpsertDraft({ ...activeDraft, sourceType: e.target.value as SourceType })
                }
                data-testid={`reverify-sourcetype-${activeFieldState.claimField}`}
              >
                {SOURCE_TYPES.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </label>

            <label className="field">
              <span>Reverification timestamp (ISO 8601, not future)</span>
              <input
                type="text"
                value={activeDraft.verifiedAt}
                onChange={(e) => onUpsertDraft({ ...activeDraft, verifiedAt: e.target.value })}
                data-testid={`reverify-time-${activeFieldState.claimField}`}
              />
            </label>

            <label className="field field--wide">
              <span>New official HTTPS URL</span>
              <input
                type="url"
                value={activeDraft.sourceUrl}
                onChange={(e) => onUpsertDraft({ ...activeDraft, sourceUrl: e.target.value })}
                placeholder="https://publisher.example/submissions"
                data-testid={`reverify-url-${activeFieldState.claimField}`}
              />
            </label>

            <label className="field field--wide">
              <span>
                New verbatim official excerpt (must relate to {activeFieldState.claimField})
              </span>
              <textarea
                rows={3}
                value={activeDraft.excerpt}
                onChange={(e) => onUpsertDraft({ ...activeDraft, excerpt: e.target.value })}
                placeholder="Paste verbatim text from the publisher's official guidelines page..."
                data-testid={`reverify-excerpt-${activeFieldState.claimField}`}
              />
            </label>

            <label className="field field--wide">
              <span>Update reason</span>
              <input
                type="text"
                value={activeDraft.reason}
                onChange={(e) => onUpsertDraft({ ...activeDraft, reason: e.target.value })}
                placeholder="e.g. Manually checked official 2026 submission guidelines page"
                data-testid={`reverify-reason-${activeFieldState.claimField}`}
              />
            </label>

            {activeFieldState.verificationStatus === 'disputed' && (
              <label className="field field--wide">
                <span>Official conflict resolution note (required for disputed → verified)</span>
                <input
                  type="text"
                  value={activeDraft.conflictResolutionNote ?? ''}
                  onChange={(e) =>
                    onUpsertDraft({ ...activeDraft, conflictResolutionNote: e.target.value })
                  }
                  placeholder="Explain how the new official page resolves the prior contradiction"
                  data-testid={`reverify-conflict-note-${activeFieldState.claimField}`}
                />
              </label>
            )}
          </div>

          <label className="checkbox-pill">
            <input
              type="checkbox"
              checked={activeDraft.confirmedByUser}
              onChange={(e) => onUpsertDraft({ ...activeDraft, confirmedByUser: e.target.checked })}
              data-testid={`reverify-confirm-${activeFieldState.claimField}`}
            />
            <span>
              I manually verified this field on the official HTTPS page (confirm for Update
              Proposal; static catalog remains unchanged)
            </span>
          </label>

          {activeTransitionCheck !== null && !activeTransitionCheck.ok && (
            <div className="app__error" role="alert" data-testid="reverify-field-errors">
              {activeTransitionCheck.errors.map((err, idx) => (
                <p key={`${err.path}-${idx}`}>
                  {err.path}: {err.message}
                </p>
              ))}
            </div>
          )}

          {activeTransitionCheck !== null && activeTransitionCheck.ok && (
            <div className="check-item" data-testid="reverify-field-valid">
              <strong>Field draft passes lifecycle validation.</strong> Generate the Update Proposal
              below to export and preview deterministic engine impact.
            </div>
          )}
        </div>
      )}

      <div className="reverify-actions">
        <button
          type="button"
          className="btn"
          onClick={handleGenerateProposal}
          data-testid="reverify-generate-proposal"
        >
          Generate Catalog Update Proposal JSON ({drafts.filter((d) => d.confirmedByUser).length}{' '}
          confirmed)
        </button>
        {validatedProposal !== null && (
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => onProposalGenerated(null)}
          >
            Clear Proposal
          </button>
        )}
      </div>

      {proposalErrors.length > 0 && (
        <div className="app__error" role="alert" data-testid="reverify-proposal-errors">
          {proposalErrors.map((msg, idx) => (
            <p key={idx}>{msg}</p>
          ))}
        </div>
      )}

      {validatedProposal !== null && proposalJsonText !== null && (
        <div className="reverify-proposal-box" data-testid="reverify-proposal-output">
          <div className="reverify-notice">
            <strong>Unapplied Update Proposal (Static Catalog Unchanged):</strong> Review and apply
            explicitly to static catalog source files in Git.{' '}
            <code>appliedToStaticCatalog: false</code>
          </div>
          <pre className="artifact-preview" data-testid="reverify-proposal-json">
            {proposalJsonText}
          </pre>
        </div>
      )}

      <div className="reverify-engine-preview" data-testid="reverify-engine-preview">
        <h4>Core Engine Impact Preview (Eligibility &amp; Scheduler)</h4>
        <p className="panel__subtitle">
          Computed strictly by <code>evaluateEligibility()</code> and{' '}
          <code>scheduleSubmissions()</code>. Static catalog rules are shown on the left; confirmed
          proposal simulation is shown on the right.
        </p>
        {enginePreview.staticElig.ok && (
          <div className="table-scroll">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Rule</th>
                  <th>Static Catalog</th>
                  <th>With Confirmed Proposal (Preview Only)</th>
                </tr>
              </thead>
              <tbody>
                {enginePreview.staticElig.value.rules.map((rule) => {
                  const nextRule =
                    enginePreview.previewElig !== null && enginePreview.previewElig.ok
                      ? enginePreview.previewElig.value.rules.find((r) => r.ruleId === rule.ruleId)
                      : undefined;
                  return (
                    <tr key={rule.ruleId} data-testid={`reverify-preview-rule-${rule.ruleId}`}>
                      <td>{rule.ruleId}</td>
                      <td>
                        <span className="badge">{rule.status}</span>{' '}
                        <span className="table-subtext">{rule.explanation}</span>
                      </td>
                      <td>
                        {nextRule !== undefined ? (
                          <>
                            <span className="badge">{nextRule.status}</span>{' '}
                            <span className="table-subtext">{nextRule.explanation}</span>
                          </>
                        ) : (
                          <span className="table-subtext">Generate a proposal to preview</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {enginePreview.staticSched.ok && (
          <p className="table-subtext" data-testid="reverify-scheduler-preview">
            Scheduler (static):{' '}
            {enginePreview.staticSched.value.scheduled.length > 0
              ? 'Scheduled'
              : `Unscheduled (${enginePreview.staticSched.value.unscheduled[0]?.reason ?? 'unknown'})`}
            {enginePreview.previewSched !== null && enginePreview.previewSched.ok
              ? ` · Scheduler (proposal preview): ${
                  enginePreview.previewSched.value.scheduled.length > 0
                    ? 'Scheduled'
                    : `Unscheduled (${enginePreview.previewSched.value.unscheduled[0]?.reason ?? 'unknown'})`
                }`
              : ''}
          </p>
        )}
      </div>

      <div className="audit-inspector" data-testid="reverify-import-section">
        <h4>Local Update Proposal JSON Validator (Import &amp; Verify)</h4>
        <p className="panel__subtitle">
          Paste a Catalog Update Proposal JSON to verify schema, HTTPS evidence, field relevance,
          and snapshot integrity against the current static catalog locally.
        </p>
        <textarea
          rows={4}
          value={importJson}
          onChange={(e) => setImportJson(e.target.value)}
          placeholder='{"schema": "wavehunter-catalog-update-proposal/v1", ...}'
          data-testid="reverify-import-json"
        />
        {importedProposalResult !== null && !importedProposalResult.ok && (
          <div className="app__error" role="alert" data-testid="reverify-import-error">
            {importedProposalResult.errors.map((err, idx) => (
              <p key={`${err.path}-${idx}`}>
                {err.path}: {err.message}
              </p>
            ))}
          </div>
        )}
        {importedProposalResult !== null && importedProposalResult.ok && (
          <div className="check-item" data-testid="reverify-import-success">
            <strong>
              Valid Update Proposal ({importedProposalResult.value.proposalId}):{' '}
              {importedProposalResult.value.changes.length} confirmed field change
              {importedProposalResult.value.changes.length === 1 ? '' : 's'}
            </strong>
            <p>
              Static catalog remains unchanged (<code>appliedToStaticCatalog: false</code>).
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
