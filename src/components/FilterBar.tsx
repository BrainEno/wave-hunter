/** Filter and search controls that drive the catalog view. */

import type { Dispatch, SetStateAction } from 'react';
import type { CatalogQuery } from '../domain/catalog';
import { GENRES } from '../domain/opportunity';
import { OPPORTUNITY_STATUSES, OPPORTUNITY_TYPES } from '../domain/opportunity';

interface FilterBarProps {
  readonly query: CatalogQuery;
  readonly onChange: Dispatch<SetStateAction<CatalogQuery>>;
}

export function FilterBar({ query, onChange }: FilterBarProps): React.ReactElement {
  return (
    <section className="filter-bar" aria-label="Opportunity filters">
      <label className="field field--wide">
        <span className="field__label">Search</span>
        <input
          type="search"
          value={query.search}
          placeholder="Search by title, publisher, or summary…"
          onChange={(event) => onChange((prev) => ({ ...prev, search: event.target.value }))}
        />
      </label>

      <label className="field">
        <span className="field__label">Genre</span>
        <select
          value={query.genre}
          onChange={(event) =>
            onChange((prev) => ({ ...prev, genre: event.target.value as CatalogQuery['genre'] }))
          }
        >
          <option value="all">All genres</option>
          {GENRES.map((genre) => (
            <option key={genre} value={genre}>
              {genre.charAt(0).toUpperCase() + genre.slice(1)}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field__label">Status</span>
        <select
          value={query.status}
          onChange={(event) =>
            onChange((prev) => ({ ...prev, status: event.target.value as CatalogQuery['status'] }))
          }
        >
          <option value="all">All statuses</option>
          {OPPORTUNITY_STATUSES.map((status) => (
            <option key={status} value={status}>
              {status.charAt(0).toUpperCase() + status.slice(1)}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field__label">Type</span>
        <select
          value={query.type}
          onChange={(event) =>
            onChange((prev) => ({ ...prev, type: event.target.value as CatalogQuery['type'] }))
          }
        >
          <option value="all">All types</option>
          {OPPORTUNITY_TYPES.map((type) => (
            <option key={type} value={type}>
              {type.charAt(0).toUpperCase() + type.slice(1)}
            </option>
          ))}
        </select>
      </label>

      <label className="field">
        <span className="field__label">Deadline</span>
        <select
          value={query.deadline}
          onChange={(event) =>
            onChange((prev) => ({
              ...prev,
              deadline: event.target.value as CatalogQuery['deadline'],
            }))
          }
        >
          <option value="all">All deadlines</option>
          <option value="known">Known deadline</option>
          <option value="unknown">Unknown deadline</option>
        </select>
      </label>

      <button
        type="button"
        className="filter-bar__reset"
        onClick={() =>
          onChange({ search: '', genre: 'all', status: 'all', type: 'all', deadline: 'all' })
        }
      >
        Reset filters
      </button>
    </section>
  );
}
