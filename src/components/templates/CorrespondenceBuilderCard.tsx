/**
 * 100% offline idiomatic English literary correspondence builder card
 * (Cover Letter, Withdrawal Notice, Status Query, Rights Clarification).
 */

import { useMemo, useState } from 'react';
import type { Opportunity } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import type { MessageKey } from '../../i18n/messages';
import { generateLiteraryCorrespondence } from '../../templates/correspondence';
import type { CorrespondenceKind } from '../../templates/types';
import type { TrackedWork } from '../../tracker/types';

interface CorrespondenceBuilderCardProps {
  readonly work: TrackedWork;
  readonly opportunity: Opportunity;
}

const LETTER_KINDS: readonly CorrespondenceKind[] = [
  'cover_letter',
  'withdrawal_notice',
  'status_query',
  'rights_clarification',
];

export function CorrespondenceBuilderCard({
  work,
  opportunity,
}: CorrespondenceBuilderCardProps): React.ReactElement {
  const { locale, t } = useI18n();
  const isZh = locale === 'zh-CN';
  const [kind, setKind] = useState<CorrespondenceKind>('cover_letter');
  const [authorName, setAuthorName] = useState('A. Writer');
  const [authorBio, setAuthorBio] = useState('');
  const [isSimultaneous, setIsSimultaneous] = useState(true);
  const [submittedDate, setSubmittedDate] = useState(new Date().toISOString().slice(0, 10));
  const [copied, setCopied] = useState(false);

  const letter = useMemo(
    () =>
      generateLiteraryCorrespondence({
        kind,
        authorName: authorName.trim() || 'Author',
        ...(authorBio.trim().length > 0 ? { authorBioEn: authorBio.trim() } : {}),
        workTitle: work.title,
        genre: work.genre,
        wordCount: work.wordCount,
        publisherName: opportunity.publisher,
        opportunityTitle: opportunity.title,
        isSimultaneous,
        ...(submittedDate ? { submittedDateIso: submittedDate } : {}),
      }),
    [kind, opportunity, work, authorName, authorBio, isSimultaneous, submittedDate],
  );

  async function handleCopy(): Promise<void> {
    const fullText = `Subject: ${letter.subjectEn}\n\n${letter.bodyEn}`;
    try {
      await navigator.clipboard.writeText(fullText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="subpanel" data-testid="correspondence-builder-card">
      <h3>{t('preflight.lettersHeading')}</h3>

      <div className="form-grid">
        <label className="field">
          <span className="field__label">{t('preflight.letterKindLabel')}</span>
          <select
            value={kind}
            onChange={(e) => setKind(e.currentTarget.value as CorrespondenceKind)}
            data-testid="letter-kind-select"
          >
            {LETTER_KINDS.map((k) => (
              <option key={k} value={k}>
                {t(`preflight.kind.${k}` as MessageKey)}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="field__label">{t('preflight.authorNameLabel')}</span>
          <input
            type="text"
            value={authorName}
            onChange={(e) => setAuthorName(e.currentTarget.value)}
            maxLength={120}
            data-testid="letter-author-name"
          />
        </label>

        {(kind === 'withdrawal_notice' || kind === 'status_query') && (
          <label className="field">
            <span className="field__label">{t('preflight.submittedDateLabel')}</span>
            <input
              type="date"
              value={submittedDate}
              onChange={(e) => setSubmittedDate(e.currentTarget.value)}
              data-testid="letter-submitted-date"
            />
          </label>
        )}

        {kind === 'cover_letter' && (
          <label className="field field--checkbox">
            <input
              type="checkbox"
              checked={isSimultaneous}
              onChange={(e) => setIsSimultaneous(e.currentTarget.checked)}
              data-testid="letter-sim-toggle"
            />
            <span>{t('preflight.simultaneousToggle')}</span>
          </label>
        )}
      </div>

      {kind === 'cover_letter' && (
        <label className="field">
          <span className="field__label">{t('preflight.authorBioLabel')}</span>
          <input
            type="text"
            value={authorBio}
            onChange={(e) => setAuthorBio(e.currentTarget.value)}
            maxLength={400}
            data-testid="letter-author-bio"
          />
        </label>
      )}

      <div className="letter-preview">
        <div className="letter-preview__subject">
          <strong>{t('preflight.subjectLabel')}:</strong>{' '}
          <code data-testid="letter-subject-output">{letter.subjectEn}</code>
        </div>
        <label className="field">
          <span className="field__label">{t('preflight.bodyLabel')}</span>
          <textarea rows={10} readOnly value={letter.bodyEn} data-testid="letter-body-output" />
        </label>
        <div className="panel__actions">
          <button
            type="button"
            className="btn btn--primary"
            onClick={() => void handleCopy()}
            data-testid="letter-copy-btn"
          >
            {copied ? t('preflight.copied') : t('preflight.copyDraft')}
          </button>
        </div>
      </div>

      <div className="etiquette-box">
        <h4>{t('preflight.etiquetteHeading')}</h4>
        <ul>
          {letter.annotations.map((ann, idx) => (
            <li key={idx}>
              <strong>{isZh ? ann.sectionZh : ann.sectionEn}:</strong>{' '}
              {isZh ? ann.etiquetteTipZh : ann.etiquetteTipEn}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
