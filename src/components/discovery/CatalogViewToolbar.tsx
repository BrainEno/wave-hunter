/**
 * Atelier Press — Discovery Gallery View Mode, Quick-Filter Chips & Sort Toolbar.
 */

import { FilterChipBar } from '../../design-system/patterns/FilterChipBar';
import { SegmentedControl } from '../../design-system/patterns/SegmentedControl';
import { useI18n } from '../../i18n/I18nContext';
import type { CatalogQuickFilterId, CatalogSortMode, CatalogViewMode } from './catalogViewLogic';

export interface CatalogViewToolbarProps {
  readonly viewMode: CatalogViewMode;
  readonly onViewModeChange: (mode: CatalogViewMode) => void;
  readonly activeQuickFilters: readonly CatalogQuickFilterId[];
  readonly onToggleQuickFilter: (id: CatalogQuickFilterId) => void;
  readonly onClearQuickFilters: () => void;
  readonly quickFilterCounts: Readonly<Record<CatalogQuickFilterId, number>>;
  readonly sortMode: CatalogSortMode;
  readonly onSortModeChange: (mode: CatalogSortMode) => void;
}

export function CatalogViewToolbar({
  viewMode,
  onViewModeChange,
  activeQuickFilters,
  onToggleQuickFilter,
  onClearQuickFilters,
  quickFilterCounts,
  sortMode,
  onSortModeChange,
}: CatalogViewToolbarProps): React.ReactElement {
  const { locale } = useI18n();
  const isZh = locale === 'zh-CN';

  return (
    <div className="discovery-toolbar" data-testid="discovery-view-toolbar">
      <FilterChipBar
        ariaLabel={isZh ? '快捷筛选标签' : 'Quick filter presets'}
        testId="discovery-quick-filters"
        clearLabel={isZh ? '清空快捷筛选' : 'Clear presets'}
        onClearAll={onClearQuickFilters}
        onToggle={(id) => onToggleQuickFilter(id as CatalogQuickFilterId)}
        chips={[
          {
            id: 'open_only',
            label: isZh ? '正在征稿' : 'Open Now',
            count: quickFilterCounts.open_only,
            icon: 'compass',
            active: activeQuickFilters.includes('open_only'),
            testId: 'quick-filter-open_only',
          },
          {
            id: 'fee_free_open',
            label: isZh ? '免审稿费开放' : 'Fee-Free Open',
            count: quickFilterCounts.fee_free_open,
            icon: 'sparkles',
            active: activeQuickFilters.includes('fee_free_open'),
            testId: 'quick-filter-fee_free_open',
          },
          {
            id: 'simultaneous_ok',
            label: isZh ? '允许一稿多投' : 'Simultaneous OK',
            count: quickFilterCounts.simultaneous_ok,
            icon: 'layers',
            active: activeQuickFilters.includes('simultaneous_ok'),
            testId: 'quick-filter-simultaneous_ok',
          },
          {
            id: 'verified_only',
            label: isZh ? '官方已核验' : 'Verified Only',
            count: quickFilterCounts.verified_only,
            icon: 'verified',
            active: activeQuickFilters.includes('verified_only'),
            testId: 'quick-filter-verified_only',
          },
        ]}
      />

      <div className="discovery-toolbar__controls">
        <label className="discovery-sort">
          <span className="discovery-sort__label">{isZh ? '排序' : 'Sort'}</span>
          <select
            value={sortMode}
            onChange={(e) => onSortModeChange(e.currentTarget.value as CatalogSortMode)}
            data-testid="discovery-sort-select"
          >
            <option value="default">{isZh ? '策展默认顺序' : 'Curated Default'}</option>
            <option value="publisher_az">{isZh ? '出版商 A–Z' : 'Publisher A–Z'}</option>
            <option value="deadline_soonest">{isZh ? '截稿日由近到远' : 'Soonest Deadline'}</option>
            <option value="word_count_desc">
              {isZh ? '字数上限由高到低' : 'Highest Word Limit'}
            </option>
          </select>
        </label>

        <SegmentedControl<CatalogViewMode>
          ariaLabel={isZh ? '目录视图模式' : 'Catalog view mode'}
          value={viewMode}
          onChange={onViewModeChange}
          testId="discovery-view-switcher"
          options={[
            {
              value: 'split',
              label: isZh ? '分栏精读' : 'Split',
              icon: 'book-open',
              testId: 'view-mode-split',
            },
            {
              value: 'grid',
              label: isZh ? '画报网格' : 'Magazine',
              icon: 'columns',
              testId: 'view-mode-grid',
            },
            {
              value: 'table',
              label: isZh ? '速览简表' : 'Table',
              icon: 'density',
              testId: 'view-mode-table',
            },
          ]}
        />
      </div>
    </div>
  );
}
