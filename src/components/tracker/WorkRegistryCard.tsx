/**
 * Metadata-only work registry card for the Local Submission Tracker.
 * Never accepts or stores manuscript body text.
 */

import { useState } from 'react';
import { GENRES, type Genre } from '../../domain/opportunity';
import { useI18n } from '../../i18n/I18nContext';
import type { TrackedWork, WorkAiDisclosure } from '../../tracker/types';

interface WorkRegistryCardProps {
  readonly works: readonly TrackedWork[];
  readonly onAddWork: (work: TrackedWork) => void;
  readonly onDeleteWork: (workId: string) => void;
  readonly defaultWordCount: number | null;
}

export function WorkRegistryCard({
  works,
  onAddWork,
  onDeleteWork,
  defaultWordCount,
}: WorkRegistryCardProps): React.ReactElement {
  const { locale, t } = useI18n();
  const [title, setTitle] = useState('');
  const [genre, setGenre] = useState<Genre>('fiction');
  const [wordCount, setWordCount] = useState<string>(
    defaultWordCount !== null ? String(defaultWordCount) : '3000',
  );
  const [language, setLanguage] = useState('en');
  const [previouslyPublished, setPreviouslyPublished] = useState(false);
  const [aiDisclosure, setAiDisclosure] = useState<WorkAiDisclosure>('none');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    const trimmedTitle = title.trim();
    const parsedWords = Number.parseInt(wordCount, 10);
    if (!trimmedTitle) {
      setError(locale === 'zh-CN' ? '请输入作品标题。' : 'Please enter a work title.');
      return;
    }
    if (!Number.isInteger(parsedWords) || parsedWords < 1 || parsedWords > 500_000) {
      setError(
        locale === 'zh-CN'
          ? '词数必须是 1 到 500000 之间的整数。'
          : 'Word count must be an integer between 1 and 500,000.',
      );
      return;
    }

    const now = new Date().toISOString();
    const work: TrackedWork = {
      id: `work-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      title: trimmedTitle,
      genre,
      wordCount: parsedWords,
      language: language.trim() || 'en',
      previouslyPublished,
      aiDisclosure,
      ...(notes.trim().length > 0 ? { notes: notes.trim().slice(0, 400) } : {}),
      createdAt: now,
      updatedAt: now,
    };

    onAddWork(work);
    setTitle('');
    setNotes('');
    setError(null);
  }

  return (
    <section className="subpanel" data-testid="tracker-works-card">
      <h3>{t('tracker.worksHeading')}</h3>
      <form className="tracker-form" onSubmit={handleSubmit}>
        <div className="form-grid">
          <label className="field">
            <span className="field__label">{t('tracker.workTitleLabel')}</span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.currentTarget.value)}
              placeholder={t('tracker.workTitlePlaceholder')}
              maxLength={160}
              data-testid="tracker-work-title"
            />
          </label>
          <label className="field">
            <span className="field__label">{t('tracker.workGenreLabel')}</span>
            <select
              value={genre}
              onChange={(e) => setGenre(e.currentTarget.value as Genre)}
              data-testid="tracker-work-genre"
            >
              {GENRES.map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">{t('tracker.workWordsLabel')}</span>
            <input
              type="number"
              min={1}
              max={500000}
              value={wordCount}
              onChange={(e) => setWordCount(e.currentTarget.value)}
              data-testid="tracker-work-words"
            />
          </label>
          <label className="field">
            <span className="field__label">{t('tracker.workLanguageLabel')}</span>
            <input
              type="text"
              value={language}
              onChange={(e) => setLanguage(e.currentTarget.value)}
              maxLength={32}
              data-testid="tracker-work-language"
            />
          </label>
          <label className="field">
            <span className="field__label">{t('tracker.workAiLabel')}</span>
            <select
              value={aiDisclosure}
              onChange={(e) => setAiDisclosure(e.currentTarget.value as WorkAiDisclosure)}
              data-testid="tracker-work-ai"
            >
              <option value="none">{t('tracker.workAiNone')}</option>
              <option value="editorial_only">{t('tracker.workAiEditorial')}</option>
              <option value="assisted_drafting">{t('tracker.workAiDrafting')}</option>
            </select>
          </label>
          <label className="field field--checkbox">
            <input
              type="checkbox"
              checked={previouslyPublished}
              onChange={(e) => setPreviouslyPublished(e.currentTarget.checked)}
              data-testid="tracker-work-prev-pub"
            />
            <span>{t('tracker.workPrevPublished')}</span>
          </label>
        </div>

        <label className="field">
          <span className="field__label">{t('tracker.workNotesLabel')}</span>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.currentTarget.value)}
            maxLength={400}
            data-testid="tracker-work-notes"
          />
        </label>

        {error && (
          <p className="inline-error" role="alert">
            {error}
          </p>
        )}

        <div className="panel__actions">
          <button type="submit" className="btn btn--primary" data-testid="tracker-add-work-btn">
            {t('tracker.addWork')}
          </button>
        </div>
      </form>

      {works.length === 0 ? (
        <p className="muted" data-testid="tracker-no-works">
          {t('tracker.noWorks')}
        </p>
      ) : (
        <ul className="work-list" data-testid="tracker-work-list">
          {works.map((w) => (
            <li key={w.id} className="work-list__item" data-testid={`tracker-work-${w.id}`}>
              <div>
                <strong>{w.title}</strong>{' '}
                <span className="badge badge--review">
                  {w.genre} · {w.wordCount.toLocaleString()} words · {w.language}
                </span>
                {w.previouslyPublished && (
                  <span className="badge badge--unknown">
                    {locale === 'zh-CN' ? '曾发表' : 'reprint'}
                  </span>
                )}
                {w.notes && <p className="muted">{w.notes}</p>}
              </div>
              <button
                type="button"
                className="btn btn--ghost"
                onClick={() => onDeleteWork(w.id)}
                data-testid={`tracker-delete-work-${w.id}`}
              >
                {t('tracker.deleteWork')}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
