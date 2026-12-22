/**
 * Deterministic eligibility checker panel.
 *
 * Every rendered rule, status, explanation, source URL, excerpt, and
 * verification timestamp comes directly from the pure `checkEligibilityAction`
 * / `evaluateEligibility` output — never from model-generated prose.
 */

import { useMemo, useState } from 'react';
import { GENRES, type Genre } from '../domain/opportunity';
import type { DemoCheckableEntry } from '../data/demoEvidence';
import type { RealCheckableEntry } from '../data/realCatalog';
import { checkEligibilityAction, type CoreActionContext } from '../agent/coreActions';
import type { EligibilityDecision, RuleStatus } from '../eligibility/engine';

export type CheckableEntry = RealCheckableEntry | DemoCheckableEntry;

interface EligibilityPanelProps {
  readonly entries: readonly CheckableEntry[];
  readonly selectedOpportunityId: string;
  readonly onSelectOpportunityId: (id: string) => void;
  readonly wordCount: number | null;
  readonly onWordCountChange: (value: number | null) => void;
  readonly asOfIso: string;
}

type TriBoolOption = 'unknown' | 'true' | 'false';

function parseTriBool(value: TriBoolOption): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

function formatDecisionLabel(decision: EligibilityDecision): string {
  switch (decision) {
    case 'eligible':
      return 'Eligible (all checked rules pass)';
    case 'ineligible':
      return 'Ineligible (one or more rules fail)';
    case 'needs-manual-verification':
      return 'Needs manual verification (unknown evidence or policy)';
    default: {
      const exhaustive: never = decision;
      return exhaustive;
    }
  }
}

function ruleBadgeClass(status: RuleStatus): string {
  if (status === 'pass') return 'badge badge--open';
  if (status === 'fail') return 'badge badge--closed';
  return 'badge badge--unknown';
}

export function EligibilityPanel({
  entries,
  selectedOpportunityId,
  onSelectOpportunityId,
  wordCount,
  onWordCountChange,
  asOfIso,
}: EligibilityPanelProps): React.ReactElement {
  const [genre, setGenre] = useState<Genre>('fiction');
  const [language, setLanguage] = useState('en');
  const [published, setPublished] = useState<TriBoolOption>('false');
  const [simultaneous, setSimultaneous] = useState<TriBoolOption>('true');
  const [maxFeeAmount, setMaxFeeAmount] = useState('10');
  const [maxFeeCurrency, setMaxFeeCurrency] = useState('USD');
  const [aiUse, setAiUse] = useState<'none' | 'used' | 'unknown'>('none');
  const [rightsInput, setRightsInput] = useState('');
  const [maxEvidenceAgeDays, setMaxEvidenceAgeDays] = useState('90');

  const realEntries = useMemo(
    () => entries.filter((entry) => entry.sourceKind === 'real_publisher'),
    [entries],
  );
  const nodeEntries = useMemo(
    () => entries.filter((entry) => entry.sourceKind === 'publisher_node_demo'),
    [entries],
  );
  const catalogEntries = useMemo(
    () => entries.filter((entry) => entry.sourceKind === 'catalog_demo'),
    [entries],
  );

  const actionContext = useMemo<CoreActionContext>(() => {
    return {
      opportunities: entries.map((entry) => entry.opportunity),
      eligibilityEvidenceByOpportunity: new Map(
        entries.map((entry) => [entry.opportunity.id, entry.eligibilityEvidence]),
      ),
      schedulerEvidence: entries.flatMap((entry) => entry.schedulerEvidence),
    };
  }, [entries]);

  const result = useMemo(() => {
    const parsedMaxFee = maxFeeAmount.trim() === '' ? null : Number(maxFeeAmount);
    const parsedAge = Number.parseInt(maxEvidenceAgeDays, 10);
    const rightsConstraints = rightsInput
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0);

    const parsedPublished = parseTriBool(published);
    const parsedSimultaneous = parseTriBool(simultaneous);
    const author: Record<string, unknown> = {
      genre,
      language: language.trim() || 'en',
      aiUse,
      rightsConstraints,
      ...(wordCount !== null ? { wordCount } : {}),
      ...(parsedPublished !== null ? { published: parsedPublished } : {}),
      ...(parsedSimultaneous !== null
        ? { simultaneousSubmissionsAllowed: parsedSimultaneous }
        : {}),
      ...(parsedMaxFee !== null && Number.isFinite(parsedMaxFee)
        ? {
            maximumFee: {
              amount: parsedMaxFee,
              currency: maxFeeCurrency.trim().toUpperCase() || 'USD',
            },
          }
        : {}),
    };

    return checkEligibilityAction.handler(
      {
        opportunityId: selectedOpportunityId,
        asOf: asOfIso,
        maxEvidenceAgeDays: Number.isNaN(parsedAge) ? 90 : parsedAge,
        author,
      },
      actionContext,
    );
  }, [
    actionContext,
    aiUse,
    asOfIso,
    genre,
    language,
    maxEvidenceAgeDays,
    maxFeeAmount,
    maxFeeCurrency,
    published,
    rightsInput,
    selectedOpportunityId,
    simultaneous,
    wordCount,
  ]);

  const selectedEntry = entries.find((entry) => entry.opportunity.id === selectedOpportunityId);

  const counts = useMemo(() => {
    if (!result.ok) return { pass: 0, fail: 0, unknown: 0 };
    return result.value.rules.reduce(
      (acc, rule) => ({
        pass: acc.pass + (rule.status === 'pass' ? 1 : 0),
        fail: acc.fail + (rule.status === 'fail' ? 1 : 0),
        unknown: acc.unknown + (rule.status === 'unknown' ? 1 : 0),
      }),
      { pass: 0, fail: 0, unknown: 0 },
    );
  }, [result]);

  return (
    <section
      className="panel eligibility-panel"
      aria-labelledby="eligibility-heading"
      data-testid="eligibility-panel"
    >
      <div className="panel__head">
        <div>
          <h2 id="eligibility-heading">Deterministic Eligibility Checker</h2>
          <p className="panel__subtitle">
            Evaluates structured work attributes against verified official publisher evidence or
            separate synthetic demo fixtures. Every rule returns <code>pass</code>,{' '}
            <code>fail</code>, or <code>unknown</code> with its source URL, excerpt, and
            verification timestamp.
          </p>
        </div>
        <span
          className={
            selectedEntry?.sourceKind === 'real_publisher'
              ? 'badge badge--verified'
              : 'badge badge--review'
          }
        >
          {selectedEntry?.sourceKind === 'real_publisher'
            ? 'Real official evidence'
            : 'Synthetic demo evidence'}
        </span>
      </div>

      <div className="form-grid">
        <label className="field form-grid__wide">
          <span className="field__label">Opportunity / Publisher node</span>
          <select
            value={selectedOpportunityId}
            onChange={(event) => onSelectOpportunityId(event.currentTarget.value)}
            data-testid="eligibility-opportunity-select"
          >
            {realEntries.length > 0 && (
              <optgroup label="Real Publishers (Official Guidelines)">
                {realEntries.map((entry) => (
                  <option key={entry.opportunity.id} value={entry.opportunity.id}>
                    {entry.opportunity.publisher} — {entry.opportunity.title}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup label="Fictional Publisher Nodes (2027 demo fixtures)">
              {nodeEntries.map((entry) => (
                <option key={entry.opportunity.id} value={entry.opportunity.id}>
                  {entry.opportunity.publisher} — {entry.opportunity.title}
                </option>
              ))}
            </optgroup>
            <optgroup label="Synthetic Demo Catalog">
              {catalogEntries.map((entry) => (
                <option key={entry.opportunity.id} value={entry.opportunity.id}>
                  {entry.opportunity.publisher} — {entry.opportunity.title}
                </option>
              ))}
            </optgroup>
          </select>
        </label>

        <label className="field">
          <span className="field__label">Genre</span>
          <select
            value={genre}
            onChange={(event) => setGenre(event.currentTarget.value as Genre)}
            data-testid="eligibility-genre"
          >
            {GENRES.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="field__label">Language</span>
          <input
            type="text"
            value={language}
            onChange={(event) => setLanguage(event.currentTarget.value)}
            placeholder="en"
            data-testid="eligibility-language"
          />
        </label>

        <label className="field">
          <span className="field__label">Word count (numeric only)</span>
          <input
            type="number"
            min={0}
            step={1}
            value={wordCount === null ? '' : String(wordCount)}
            onChange={(event) => {
              const raw = event.currentTarget.value.trim();
              if (raw === '') {
                onWordCountChange(null);
              } else {
                const parsed = Number.parseInt(raw, 10);
                onWordCountChange(Number.isNaN(parsed) ? null : Math.max(0, parsed));
              }
            }}
            placeholder="Unknown"
            data-testid="eligibility-word-count"
          />
        </label>

        <label className="field">
          <span className="field__label">Previously published</span>
          <select
            value={published}
            onChange={(event) => setPublished(event.currentTarget.value as TriBoolOption)}
          >
            <option value="false">No (unpublished)</option>
            <option value="true">Yes</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>

        <label className="field">
          <span className="field__label">Simultaneous submissions</span>
          <select
            value={simultaneous}
            onChange={(event) => setSimultaneous(event.currentTarget.value as TriBoolOption)}
            data-testid="eligibility-simultaneous"
          >
            <option value="true">Yes (submitting elsewhere)</option>
            <option value="false">No (exclusive)</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>

        <label className="field">
          <span className="field__label">Max fee</span>
          <input
            type="number"
            min={0}
            step="0.5"
            value={maxFeeAmount}
            onChange={(event) => setMaxFeeAmount(event.currentTarget.value)}
            placeholder="Unknown"
            data-testid="eligibility-max-fee"
          />
        </label>

        <label className="field">
          <span className="field__label">Currency</span>
          <input
            type="text"
            maxLength={3}
            value={maxFeeCurrency}
            onChange={(event) => setMaxFeeCurrency(event.currentTarget.value.toUpperCase())}
            placeholder="USD"
          />
        </label>

        <label className="field">
          <span className="field__label">AI assistance used</span>
          <select
            value={aiUse}
            onChange={(event) => setAiUse(event.currentTarget.value as 'none' | 'used' | 'unknown')}
            data-testid="eligibility-ai-use"
          >
            <option value="none">None</option>
            <option value="used">Used</option>
            <option value="unknown">Unknown</option>
          </select>
        </label>

        <label className="field">
          <span className="field__label">Max evidence age (days)</span>
          <input
            type="number"
            min={0}
            step={1}
            value={maxEvidenceAgeDays}
            onChange={(event) => setMaxEvidenceAgeDays(event.currentTarget.value)}
          />
        </label>

        <label className="field form-grid__wide">
          <span className="field__label">Rights constraints (comma-separated, optional)</span>
          <input
            type="text"
            value={rightsInput}
            onChange={(event) => setRightsInput(event.currentTarget.value)}
            placeholder="e.g. exclusive-first-serial"
            data-testid="eligibility-rights"
          />
        </label>
      </div>

      {!result.ok && (
        <div className="app__error" role="alert" data-testid="eligibility-errors">
          <p>Could not run eligibility check:</p>
          <ul>
            {result.errors.map((error, index) => (
              <li key={`${error.path}-${index}`}>
                <code>{error.path}</code>: {error.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.ok && (
        <div className="eligibility-result" data-testid="eligibility-result">
          <div className={`decision-banner decision-banner--${result.value.decision}`}>
            <div>
              <strong data-testid="eligibility-decision">
                {formatDecisionLabel(result.value.decision)}
              </strong>
              <p className="decision-banner__meta">
                Record: <code>{result.value.opportunityId}</code> · As of:{' '}
                <code>{asOfIso.slice(0, 10)}</code>
                {selectedEntry?.sourceKind === 'publisher_node_demo' &&
                  ' · Source: Fictional publisher node fixture'}
              </p>
            </div>
            <div className="decision-counts">
              <span className="badge badge--open">{counts.pass} pass</span>
              <span className="badge badge--closed">{counts.fail} fail</span>
              <span className="badge badge--unknown">{counts.unknown} unknown</span>
            </div>
          </div>

          <ul className="rule-list">
            {result.value.rules.map((rule) => (
              <li key={rule.ruleId} className="rule-item" data-testid={`rule-${rule.ruleId}`}>
                <div className="rule-item__head">
                  <div className="rule-item__title">
                    <code>{rule.ruleId}</code>
                    <span className={ruleBadgeClass(rule.status)}>{rule.status}</span>
                    <span className="basis-pill">{rule.basis}</span>
                  </div>
                  {rule.evidenceFreshnessDays !== null && (
                    <span className="rule-item__age">
                      Evidence age: {rule.evidenceFreshnessDays}d
                    </span>
                  )}
                </div>
                <p className="rule-item__explanation">{rule.explanation}</p>
                {rule.excerpt !== null && (
                  <blockquote className="rule-item__excerpt">{rule.excerpt}</blockquote>
                )}
                <p className="rule-item__meta">
                  Source:{' '}
                  {rule.officialSourceUrl !== null ? (
                    <code>{rule.officialSourceUrl}</code>
                  ) : (
                    <span>None</span>
                  )}{' '}
                  · Verified:{' '}
                  {rule.verificationTime !== null ? (
                    <code>{rule.verificationTime.slice(0, 10)}</code>
                  ) : (
                    <span>Unknown</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
