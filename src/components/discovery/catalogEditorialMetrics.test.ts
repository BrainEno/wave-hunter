import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../../data/realCatalog';
import type { Opportunity } from '../../domain/opportunity';
import {
  buildDeadlineHeatmapCells,
  buildDeadlineTimelineItems,
  buildEditorialStatBandItems,
  buildFeeTierDistribution,
  buildGenreDistributionBars,
} from './catalogEditorialMetrics';

function getRealOpportunities(): readonly Opportunity[] {
  const loaded = loadRealCatalog();
  if (!loaded.ok) {
    throw new Error('Failed to load real catalog in test');
  }
  return loaded.value.opportunities;
}

describe('catalogEditorialMetrics', () => {
  it('builds 12 monthly heatmap cells with deterministic totals matching known deadlines', () => {
    const opportunities = getRealOpportunities();
    const cellsEn = buildDeadlineHeatmapCells(opportunities, 'en');
    const cellsZh = buildDeadlineHeatmapCells(opportunities, 'zh-CN');
    expect(cellsEn).toHaveLength(12);
    expect(cellsZh).toHaveLength(12);
    expect(cellsEn[0]?.label).toBe('Jan');
    expect(cellsZh[0]?.label).toBe('1月');

    const totalHeatmap = cellsEn.reduce((sum, cell) => sum + cell.count, 0);
    const knownDeadlines = opportunities.filter((o) => o.deadline.kind === 'known').length;
    expect(totalHeatmap).toBe(knownDeadlines);
  });

  it('builds upcoming timeline pins sorted by days remaining', () => {
    const opportunities = getRealOpportunities();
    const items = buildDeadlineTimelineItems(opportunities, '2026-01-01T00:00:00Z', 6);
    expect(items.length).toBeLessThanOrEqual(6);
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      expect(item?.daysRemaining).toBeGreaterThanOrEqual(0);
      expect(item?.dateLabel).toMatch(/^\d+d$/);
      if (i > 0) {
        expect(items[i - 1]?.daysRemaining ?? 0).toBeLessThanOrEqual(item?.daysRemaining ?? 0);
      }
    }
  });

  it('builds 4 editorial stat band items in both EN and ZH-CN', () => {
    const opportunities = getRealOpportunities();
    const enItems = buildEditorialStatBandItems(opportunities, 'en');
    const zhItems = buildEditorialStatBandItems(opportunities, 'zh-CN');
    expect(enItems).toHaveLength(4);
    expect(zhItems).toHaveLength(4);
    expect(enItems[0]?.value).toBe(zhItems[0]?.value);
  });

  it('computes genre distribution and fee tier totals accurately', () => {
    const opportunities = getRealOpportunities();
    const genres = buildGenreDistributionBars(opportunities, 'en', 5);
    expect(genres.length).toBeGreaterThan(0);
    expect(genres.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < genres.length; i += 1) {
      expect(genres[i - 1]?.value ?? 0).toBeGreaterThanOrEqual(genres[i]?.value ?? 0);
    }

    const fees = buildFeeTierDistribution(opportunities, 'zh-CN');
    expect(fees).toHaveLength(3);
    const feeTotal = fees.reduce((sum, b) => sum + b.value, 0);
    expect(feeTotal).toBe(opportunities.length);
  });
});
