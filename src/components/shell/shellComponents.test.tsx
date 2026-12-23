import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../../data/realCatalog';
import { PrintMonographHeader } from '../../design-system/patterns/PrintMonographHeader';
import { ToastProvider } from '../../design-system/primitives/Toast';
import { ThemeProvider } from '../../design-system/theme/ThemeContext';
import type { Opportunity } from '../../domain/opportunity';
import { I18nProvider } from '../../i18n/I18nContext';
import type { TrackerState } from '../../tracker/types';
import { DesignSystemShowcaseDrawer } from './DesignSystemShowcaseDrawer';
import { EditorialVisualAtlasPanel } from './EditorialVisualAtlasPanel';
import { ShortcutsModal } from './ShortcutsModal';
import { StudioFooter } from './StudioFooter';
import { StudioMasthead } from './StudioMasthead';
import { StudioOverviewStrip } from './StudioOverviewStrip';
import { WorkspaceSidebarNav } from './WorkspaceSidebarNav';

function getRealOpportunities(): readonly Opportunity[] {
  const loaded = loadRealCatalog();
  if (!loaded.ok) {
    throw new Error('Failed to load real catalog in test');
  }
  return loaded.value.opportunities;
}

const EMPTY_TRACKER: TrackerState = {
  works: [],
  submissions: [],
};

function renderWithProviders(element: React.ReactElement): string {
  return renderToStaticMarkup(
    <ThemeProvider>
      <I18nProvider>
        <ToastProvider>{element}</ToastProvider>
      </I18nProvider>
    </ThemeProvider>,
  );
}

describe('Atelier Press Studio Shell Components', () => {
  it('renders StudioMasthead with BrandMark, theme controls, command trigger, and locale toggle', () => {
    const html = renderWithProviders(
      <StudioMasthead
        onOpenCommandPalette={() => {}}
        onOpenDesignSystem={() => {}}
        onOpenShortcuts={() => {}}
      />,
    );
    expect(html).toContain('WaveHunter');
    expect(html).toContain('studio-masthead');
    expect(html).toContain('command-palette-trigger');
    expect(html).toContain('design-system-trigger');
    expect(html).toContain('theme-toggle-paper');
    expect(html).toContain('theme-toggle-ink');
    expect(html).toContain('theme-toggle-sepia');
  });

  it('renders WorkspaceSidebarNav preserving all 12 legacy tab testids across 4 editorial domains', () => {
    const html = renderWithProviders(
      <WorkspaceSidebarNav
        activeTab="discovery"
        onSelectTab={() => {}}
        compareCount={2}
        activeSubmissionCount={3}
      />,
    );
    const expectedTabs = [
      'tab-discovery',
      'tab-eligibility',
      'tab-batch',
      'tab-compare',
      'tab-scheduler',
      'tab-tracker',
      'tab-rights',
      'tab-preflight',
      'tab-audit',
      'tab-translator',
      'tab-conformance',
      'tab-nodes',
    ];
    for (const testId of expectedTabs) {
      expect(html).toContain(`data-testid="${testId}"`);
    }
  });

  it('renders StudioOverviewStrip with live catalog metrics and SVG charts', () => {
    const opportunities = getRealOpportunities();
    const html = renderWithProviders(
      <StudioOverviewStrip opportunities={opportunities} trackerState={EMPTY_TRACKER} />,
    );
    expect(html).toContain('studio-overview-strip');
    expect(html).toContain('overview-strip-toggle');
    expect(html).toContain('overview-atlas-toggle');
    expect(html).toContain('<svg');
  });

  it('renders EditorialVisualAtlasPanel with 12-month heatmap, stat band, and design audit', () => {
    const opportunities = getRealOpportunities();
    const html = renderWithProviders(<EditorialVisualAtlasPanel opportunities={opportunities} />);
    expect(html).toContain('editorial-visual-atlas');
    expect(html).toContain('atlas-stat-band');
    expect(html).toContain('atlas-deadline-heatmap');
    expect(html).toContain('atlas-design-audit-summary');
    expect(html).toContain('PASS');
  });

  it('renders DesignSystemShowcaseDrawer when open with WCAG table and token export controls', () => {
    const html = renderWithProviders(<DesignSystemShowcaseDrawer open={true} onClose={() => {}} />);
    expect(html).toContain('design-system-drawer');
    expect(html).toContain('ds-contrast-table');
    expect(html).toContain('ds-token-export-section');
    expect(html).toContain('ds-export-json-btn');
    expect(html).toContain('ds-export-css-btn');
    expect(html).toContain('ds-export-wcag-btn');
  });

  it('renders ShortcutsModal, StudioFooter, and PrintMonographHeader cleanly', () => {
    const shortcutsHtml = renderWithProviders(<ShortcutsModal open={true} onClose={() => {}} />);
    expect(shortcutsHtml).toContain('shortcuts-modal');

    const footerHtml = renderWithProviders(
      <StudioFooter onOpenCommandPalette={() => {}} onOpenDesignSystem={() => {}} />,
    );
    expect(footerHtml).toContain('studio-footer');

    const printHtml = renderToStaticMarkup(
      <PrintMonographHeader
        kicker="ATELIER PRESS"
        title="Submission Dossier"
        metadata={[{ label: 'Markets', value: '25' }]}
      />,
    );
    expect(printHtml).toContain('print-monograph-header');
    expect(printHtml).toContain('Submission Dossier');
    expect(printHtml).toContain('25');
  });
});
