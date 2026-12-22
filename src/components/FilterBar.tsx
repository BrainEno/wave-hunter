/** Filter and search controls that drive the catalog view. */

import type { Dispatch, SetStateAction } from 'react';
import type { CatalogQuery } from '../domain/catalog';
import { GENRES, OPPORTUNITY_STATUSES, OPPORTUNITY_TYPES } from '../domain/opportunity';
import { useI18n } from '../i18n/I18nContext';
import { formatGenre, formatStatus, formatType } from './format';

interface FilterBarProps {
  readonly query: CatalogQuery;
  readonly onChange: Dispatch<SetStateAction<CatalogQuery>>;
}

export function FilterBar({ query, onChange }: FilterBarProps): React.ReactElement {
  const { locale, t } = useI18n();
  return (
    <section className="filter-bar" aria-label={t('filter.ariaLabel')}>
      <label className="field field--wide">
        <span className="field__label">{t('filter.searchLabel')}</span>
        <input
          type="search"
          value={query.search}
          placeholder={t('filter.searchPlaceholder')}
          onChange={(event) => onChange((prev) => ({ ...prev, search: event.target.value }))}
        />
      </label>

      <label className="field">
        <span className="field__label">{t('filter.genreLabel')}</span>
        <select
          value={query.genre}
          onChange={(event) =>
            onChange((prev) => ({ ...prev, genre: event.target.value as CatalogQuery['genre'] }))
          }
        >
          <option value="all">{t('filter.allGenres')}</option>
          {GENRES.map((genre) => (
            <option key={genre} value={genre}>
              {locale === 'zh-CN'
                ? formatGenre(genre, locale)
                : genre.charAt(0).toUpperCase() + genre.slice(1)}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field__label">{t('filter.statusLabel')}</span>
        <select
          value={query.status}
          onChange={(event) =>
            onChange((prev) => ({ ...prev, status: event.target.value as CatalogQuery['status'] }))
          }
        >
          <option value="all">{t('filter.allStatuses')}</option>
          {OPPORTUNITY_STATUSES.map((status) => (
            <option key={status} value={status}>
              {formatStatus(status, locale)}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field__label">{t('filter.typeLabel')}</span>
        <select
          value={query.type}
          onChange={(event) =>
            onChange((prev) => ({ ...prev, type: event.target.value as CatalogQuery['type'] }))
          }
        >
          <option value="all">{t('filter.allTypes')}</option>
          {OPPORTUNITY_TYPES.map((type) => (
            <option key={type} value={type}>
              {formatType(type, locale)}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field__label">{t('filter.deadlineLabel')}</span>
        <select
          value={query.deadline}
          onChange={(event) =>
            onChange((prev) => ({
              ...prev,
              deadline: event.target.value as CatalogQuery['deadline'],
            }))
          }
        >
          <option value="all">{t('filter.allDeadlines')}</option>
          <option value="known">{t('filter.knownDeadline')}</option>
          <option value="unknown">{t('filter.unknownDeadline')}</option>
        </select>
      </label>

      <button
        type="button"
        className="filter-bar__reset"
        onClick={() =>
          onChange({ search: '', genre: 'all', status: 'all', type: 'all', deadline: 'all' })
        }
      >
        {t('filter.reset')}
      </button>
    </section>
  );
}
