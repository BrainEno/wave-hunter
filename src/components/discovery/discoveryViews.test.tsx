import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../../data/realCatalog';
import { ThemeProvider } from '../../design-system/theme/ThemeContext';
import type { Opportunity } from '../../domain/opportunity';
import { I18nProvider } from '../../i18n/I18nContext';
import { CatalogQuickTable } from './CatalogQuickTable';
import { CatalogViewToolbar } from './CatalogViewToolbar';
import { countQuickFilterMatches } from './catalogViewLogic';
import { MagazineGridView } from './MagazineGridView';

function getRealOpportunities(): readonly Opportunity[] {
  const loaded = loadRealCatalog();
  if (!loaded.ok) {
    throw new Error('Failed to load real catalog in test');
  }
  return loaded.value.opportunities;
}

function renderWithProviders(element: React.ReactElement): string {
  return renderToStaticMarkup(
    <ThemeProvider>
      <I18nProvider>{element}</I18nProvider>
    </ThemeProvider>,
  );
}

describe('Atelier Press Discovery Multi-View Components', () => {
  it('renders CatalogViewToolbar with view switcher, quick filter chips, and sort select', () => {
    const opportunities = getRealOpportunities();
    const counts = countQuickFilterMatches(opportunities);
    const html = renderWithProviders(
      <CatalogViewToolbar
        viewMode="split"
        onViewModeChange={() => {}}
        sortMode="default"
        onSortModeChange={() => {}}
        activeQuickFilters={['open_only']}
        onToggleQuickFilter={() => {}}
        onClearQuickFilters={() => {}}
        quickFilterCounts={counts}
      />,
    );
    expect(html).toContain('discovery-view-toolbar');
    expect(html).toContain('discovery-view-switcher');
    expect(html).toContain('discovery-quick-filters');
    expect(html).toContain('discovery-sort-select');
  });

  it('renders MagazineGridView with literary folio cover cards for catalog opportunities', () => {
    const slice = getRealOpportunities().slice(0, 4);
    const firstId = slice[0]?.id ?? null;
    const html = renderWithProviders(
      <MagazineGridView
        opportunities={slice}
        selectedId={firstId}
        onSelect={() => {}}
        onCheckEligibility={() => {}}
        onTranslateWithAgent={() => {}}
      />,
    );
    expect(html).toContain('magazine-grid-view');
    for (const opp of slice) {
      expect(html).toContain(`magazine-card-${opp.id}`);
      expect(html).toContain(opp.publisher);
    }
    expect(html).toContain('magazine-card--selected');
  });

  it('renders CatalogQuickTable with scannable rows and publisher names', () => {
    const slice = getRealOpportunities().slice(0, 5);
    const html = renderWithProviders(
      <CatalogQuickTable
        opportunities={slice}
        selectedId={slice[0]?.id ?? null}
        onSelect={() => {}}
      />,
    );
    expect(html).toContain('catalog-quick-table-view');
    expect(html).toContain('<table');
    for (const opp of slice) {
      expect(html).toContain(opp.publisher);
    }
  });
});
