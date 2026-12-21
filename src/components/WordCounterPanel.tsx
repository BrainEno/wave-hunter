/**
 * Browser-local manuscript word counter panel (ADR-0006, ADR-0007).
 *
 * Manuscript text lives strictly in React component memory. It is never
 * persisted to storage, never logged, and never transmitted. Only the numeric
 * `wordCount` leaves this panel when the user explicitly clicks
 * "Use word count in checker".
 */

import { useMemo, useState } from 'react';
import { countManuscriptLocally } from '../privacy/wordCounter';

interface WordCounterPanelProps {
  readonly onApplyWordCount: (wordCount: number) => void;
  readonly activeWordCount: number | null;
}

export function WordCounterPanel({
  onApplyWordCount,
  activeWordCount,
}: WordCounterPanelProps): React.ReactElement {
  const [draft, setDraft] = useState('');
  const [appliedNotice, setAppliedNotice] = useState<number | null>(null);

  const stats = useMemo(() => countManuscriptLocally(draft), [draft]);

  function handleApply(): void {
    onApplyWordCount(stats.wordCount);
    setAppliedNotice(stats.wordCount);
  }

  function handleClear(): void {
    setDraft('');
    setAppliedNotice(null);
  }

  return (
    <section
      className="panel word-counter"
      aria-labelledby="word-counter-heading"
      data-testid="word-counter-panel"
    >
      <div className="panel__head">
        <div>
          <h2 id="word-counter-heading">Local Manuscript Word Counter</h2>
          <p className="panel__subtitle">
            Paste fiction or poetry to compute exact submission counts in your browser. Only the
            numeric word count is ever passed to local eligibility or scheduler checks.
          </p>
        </div>
        <span className="privacy-pill" data-testid="privacy-pill">
          Local only · Never leaves browser
        </span>
      </div>

      <label className="field">
        <span className="field__label">Manuscript text (in-memory only)</span>
        <textarea
          className="word-counter__textarea"
          value={draft}
          onChange={(event) => {
            setDraft(event.currentTarget.value);
            setAppliedNotice(null);
          }}
          rows={6}
          spellCheck={false}
          autoComplete="off"
          placeholder="Paste a draft or poem here to count words and lines locally. Nothing is saved or sent anywhere."
          data-testid="word-counter-input"
        />
      </label>

      <div className="stats-grid" aria-live="polite">
        <StatCard label="Words" value={stats.wordCount.toLocaleString()} testId="stat-words" />
        <StatCard
          label="Lines (non-empty)"
          value={stats.nonEmptyLineCount.toLocaleString()}
          testId="stat-lines"
        />
        <StatCard
          label="Paragraphs / stanzas"
          value={stats.paragraphCount.toLocaleString()}
          testId="stat-paragraphs"
        />
        <StatCard
          label="Characters"
          value={stats.characterCount.toLocaleString()}
          testId="stat-chars"
        />
        <StatCard
          label="Est. reading time"
          value={
            stats.estimatedReadingMinutes === 0 ? '0 min' : `${stats.estimatedReadingMinutes} min`
          }
          testId="stat-reading-time"
        />
      </div>

      <div className="panel__actions">
        <button
          type="button"
          className="btn btn--primary"
          onClick={handleApply}
          disabled={stats.wordCount === 0}
          data-testid="apply-word-count"
        >
          Use word count ({stats.wordCount.toLocaleString()}) in checker
        </button>
        <button
          type="button"
          className="btn"
          onClick={handleClear}
          disabled={draft.length === 0}
          data-testid="clear-manuscript"
        >
          Clear text
        </button>
        {appliedNotice !== null && (
          <span className="panel__notice" role="status" data-testid="word-count-applied">
            Applied numeric count only: {appliedNotice.toLocaleString()} words.
          </span>
        )}
        {appliedNotice === null && activeWordCount !== null && (
          <span className="panel__hint">
            Active checker word count: {activeWordCount.toLocaleString()} words
          </span>
        )}
      </div>
    </section>
  );
}

function StatCard({
  label,
  value,
  testId,
}: {
  readonly label: string;
  readonly value: string;
  readonly testId: string;
}): React.ReactElement {
  return (
    <div className="stat-card">
      <span className="stat-card__label">{label}</span>
      <strong className="stat-card__value" data-testid={testId}>
        {value}
      </strong>
    </div>
  );
}
