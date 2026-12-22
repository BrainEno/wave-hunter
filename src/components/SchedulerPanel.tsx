/**
 * Deterministic submission scheduler panel.
 *
 * Consumes `planSubmissionScheduleAction` / `scheduleSubmissions` directly to
 * render a conservative, non-overlapping submission plan respecting fee budgets,
 * closing windows, simultaneous-submission policies, and evidenced response
 * times. Unknown policies are excluded conservatively and labeled explicitly.
 */

import { useMemo, useState } from 'react';
import type { CheckableEntry } from './EligibilityPanel';
import { planSubmissionScheduleAction, type CoreActionContext } from '../agent/coreActions';

interface SchedulerPanelProps {
  readonly entries: readonly CheckableEntry[];
  readonly wordCount: number | null;
  readonly asOfIso: string;
}

const DEFAULT_SELECTED_IDS = [
  'lantern-grove-fiction-demo',
  'copper-harbor-poetry-demo',
  'briarwood-speculative-demo',
];

export function SchedulerPanel({
  entries,
  wordCount,
  asOfIso,
}: SchedulerPanelProps): React.ReactElement {
  const [selectedIds, setSelectedIds] = useState<readonly string[]>(() => {
    const available = new Set(entries.map((entry) => entry.opportunity.id));
    const defaults = DEFAULT_SELECTED_IDS.filter((id) => available.has(id));
    return defaults.length > 0 ? defaults : entries.slice(0, 3).map((e) => e.opportunity.id);
  });
  const [budgetAmount, setBudgetAmount] = useState('20');
  const [budgetCurrency, setBudgetCurrency] = useState('USD');
  const [simultaneous, setSimultaneous] = useState<'true' | 'false' | 'unknown'>('true');
  const [maxEvidenceAgeDays, setMaxEvidenceAgeDays] = useState('90');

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
    if (selectedIds.length === 0) return null;
    const amount = Number(budgetAmount);
    const maxAge = Number.parseInt(maxEvidenceAgeDays, 10);
    const parsedSimultaneous =
      simultaneous === 'true' ? true : simultaneous === 'false' ? false : null;
    const work: Record<string, unknown> = {
      ...(wordCount !== null ? { wordCount } : {}),
      ...(parsedSimultaneous !== null
        ? { simultaneousSubmissionsAllowed: parsedSimultaneous }
        : {}),
      budget: {
        amount: Number.isFinite(amount) && amount >= 0 ? amount : 0,
        currency: budgetCurrency.trim().toUpperCase() || 'USD',
      },
    };
    return planSubmissionScheduleAction.handler(
      {
        opportunityIds: selectedIds,
        asOf: asOfIso,
        maxEvidenceAgeDays: Number.isNaN(maxAge) ? 90 : maxAge,
        work,
      },
      actionContext,
    );
  }, [
    actionContext,
    asOfIso,
    budgetAmount,
    budgetCurrency,
    maxEvidenceAgeDays,
    selectedIds,
    simultaneous,
    wordCount,
  ]);

  function toggleId(id: string): void {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  const totalBudget =
    Number.isFinite(Number(budgetAmount)) && Number(budgetAmount) >= 0 ? Number(budgetAmount) : 0;

  return (
    <section
      className="panel scheduler-panel"
      aria-labelledby="scheduler-heading"
      data-testid="scheduler-panel"
    >
      <div className="panel__head">
        <div>
          <h2 id="scheduler-heading">Deterministic Submission Scheduler</h2>
          <p className="panel__subtitle">
            Orders eligible opportunities by verified closing date and fee while enforcing
            simultaneous-submission constraints and your fee budget. Never invents reply times.
          </p>
        </div>
        <span className="badge badge--review">Conservative defaults</span>
      </div>

      <div className="form-grid">
        <label className="field">
          <span className="field__label">Total fee budget</span>
          <input
            type="number"
            min={0}
            step="1"
            value={budgetAmount}
            onChange={(event) => setBudgetAmount(event.currentTarget.value)}
            data-testid="scheduler-budget"
          />
        </label>

        <label className="field">
          <span className="field__label">Currency</span>
          <input
            type="text"
            maxLength={3}
            value={budgetCurrency}
            onChange={(event) => setBudgetCurrency(event.currentTarget.value.toUpperCase())}
          />
        </label>

        <label className="field">
          <span className="field__label">Simultaneous submissions</span>
          <select
            value={simultaneous}
            onChange={(event) =>
              setSimultaneous(event.currentTarget.value as 'true' | 'false' | 'unknown')
            }
            data-testid="scheduler-simultaneous"
          >
            <option value="true">Allowed where publisher permits</option>
            <option value="false">Sequential only (one at a time)</option>
            <option value="unknown">Unknown (conservative exclusion)</option>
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
      </div>

      <div className="scheduler-picker">
        <p className="field__label">Select opportunities to schedule ({selectedIds.length})</p>
        <div className="scheduler-checkboxes">
          {entries.map((entry) => {
            const checked = selectedIds.includes(entry.opportunity.id);
            return (
              <label key={entry.opportunity.id} className="checkbox-chip">
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggleId(entry.opportunity.id)}
                />
                <span>
                  {entry.opportunity.publisher}{' '}
                  <small>
                    (
                    {entry.sourceKind === 'real_publisher'
                      ? 'real'
                      : entry.sourceKind === 'publisher_node_demo'
                        ? 'synthetic node'
                        : 'synthetic demo'}
                    )
                  </small>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {result === null && (
        <p className="app__empty">Select at least one opportunity to build a schedule.</p>
      )}

      {result !== null && !result.ok && (
        <div className="app__error" role="alert">
          <p>Could not compute schedule:</p>
          <ul>
            {result.errors.map((error, index) => (
              <li key={`${error.path}-${index}`}>
                <code>{error.path}</code>: {error.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result !== null && result.ok && (
        <div className="scheduler-output" data-testid="scheduler-output">
          <div className="budget-meter">
            <div className="budget-meter__labels">
              <span>
                Budget used:{' '}
                <strong data-testid="scheduler-budget-used">
                  {result.value.currency} {result.value.budgetUsed.toFixed(2)}
                </strong>
              </span>
              <span>
                Remaining:{' '}
                <strong>
                  {result.value.currency} {result.value.budgetRemaining.toFixed(2)}
                </strong>
              </span>
            </div>
            <progress
              className="budget-meter__bar"
              value={result.value.budgetUsed}
              max={totalBudget > 0 ? totalBudget : 1}
              aria-label="Fee budget utilization"
            />
          </div>

          <div className="scheduler-columns">
            <div>
              <h3>Scheduled ({result.value.scheduled.length})</h3>
              {result.value.scheduled.length === 0 ? (
                <p className="app__empty">No opportunities could be safely scheduled.</p>
              ) : (
                <ol className="schedule-list" data-testid="schedule-list">
                  {result.value.scheduled.map((item) => (
                    <li key={item.opportunityId} className="schedule-item">
                      <div className="schedule-item__head">
                        <span className="order-pill">#{item.order}</span>
                        <strong>{item.title}</strong>
                        <span className="badge badge--open">
                          {item.fee === 0 ? 'Free' : `${item.currency} ${item.fee.toFixed(2)}`}
                        </span>
                      </div>
                      <p className="schedule-item__meta">
                        Planned date: <code>{item.plannedAt.slice(0, 10)}</code> · Evidence records:{' '}
                        {item.evidence.length}
                      </p>
                      {item.assumptions.length > 0 && (
                        <ul className="schedule-item__assumptions">
                          {item.assumptions.map((note, idx) => (
                            <li key={idx}>Assumption: {note}</li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>

            <div>
              <h3>Unscheduled ({result.value.unscheduled.length})</h3>
              {result.value.unscheduled.length === 0 ? (
                <p className="app__empty">Every selected opportunity fit the plan.</p>
              ) : (
                <ul className="unscheduled-list" data-testid="unscheduled-list">
                  {result.value.unscheduled.map((item) => (
                    <li key={item.opportunityId} className="unscheduled-item">
                      <strong>{item.title}</strong>
                      <p>{item.reason}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
