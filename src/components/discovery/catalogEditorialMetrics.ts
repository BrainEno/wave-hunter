/**
 * Atelier Press — Real-Data Catalog Editorial Analytics & Cadence Engine
 *
 * Pure deterministic projections from the active Opportunity catalog into
 * Atelier Press visualizations:
 * - 12-month deadline density heatmap cells (`SubmissionCalendarHeatmap`)
 * - Upcoming deadline timeline pins (`DeadlineTimelineStrip`)
 * - High-level editorial stat band metrics (`EditorialStatBand`)
 * - Genre & fee-tier distribution bars (`HorizontalBarChart`)
 */

import type { HeatmapCell } from '../../design-system/charts/SubmissionCalendarHeatmap';
import type { BarDatum, ChartTone } from '../../design-system/charts/types';
import type { DeadlineMilestone } from '../../design-system/patterns/DeadlineTimelineStrip';
import type { StatBandItem } from '../../design-system/patterns/EditorialStatBand';
import type { Genre, Opportunity } from '../../domain/opportunity';

const MONTH_LABELS_EN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

const MONTH_LABELS_ZH = [
  '1月',
  '2月',
  '3月',
  '4月',
  '5月',
  '6月',
  '7月',
  '8月',
  '9月',
  '10月',
  '11月',
  '12月',
] as const;

const GENRE_LABELS_ZH: Readonly<Record<Genre, string>> = {
  fiction: '小说',
  poetry: '诗歌',
  nonfiction: '非虚构',
  translation: '翻译',
  flash: '微小说',
  speculative: '推想/科幻',
  literary: '纯文学',
};

const GENRE_LABELS_EN: Readonly<Record<Genre, string>> = {
  fiction: 'Fiction',
  poetry: 'Poetry',
  nonfiction: 'Nonfiction',
  translation: 'Translation',
  flash: 'Flash',
  speculative: 'Speculative',
  literary: 'Literary',
};

/**
 * Project catalog opportunities with known deadlines into 12 calendar-month
 * heatmap cells for `SubmissionCalendarHeatmap`.
 */
export function buildDeadlineHeatmapCells(
  opportunities: readonly Opportunity[],
  locale: 'en' | 'zh-CN' = 'en',
): readonly HeatmapCell[] {
  const isZh = locale === 'zh-CN';
  const buckets: { count: number; publishers: string[] }[] = Array.from({ length: 12 }, () => ({
    count: 0,
    publishers: [],
  }));

  for (const opp of opportunities) {
    if (opp.deadline.kind !== 'known') {
      continue;
    }
    const parsed = new Date(opp.deadline.at);
    if (Number.isNaN(parsed.getTime())) {
      continue;
    }
    const monthIndex = parsed.getUTCMonth();
    const bucket = buckets[monthIndex];
    if (bucket !== undefined) {
      bucket.count += 1;
      if (bucket.publishers.length < 3) {
        bucket.publishers.push(opp.publisher);
      }
    }
  }

  return buckets.map((bucket, idx) => {
    const label = isZh
      ? (MONTH_LABELS_ZH[idx] ?? `${idx + 1}`)
      : (MONTH_LABELS_EN[idx] ?? `${idx + 1}`);
    const detail =
      bucket.publishers.length > 0
        ? bucket.publishers.join(', ')
        : isZh
          ? '暂无固定截稿'
          : 'No fixed deadlines';
    return {
      id: `m-${String(idx + 1).padStart(2, '0')}`,
      label,
      count: bucket.count,
      detail,
    };
  });
}

/**
 * Build upcoming deadline pins sorted chronologically for `DeadlineTimelineStrip`.
 * Only includes opportunities with known deadlines occurring on or after `nowIso`.
 */
export function buildDeadlineTimelineItems(
  opportunities: readonly Opportunity[],
  nowIso: string,
  maxItems = 8,
): readonly DeadlineMilestone[] {
  const nowMs = new Date(nowIso).getTime();
  if (Number.isNaN(nowMs)) {
    return [];
  }

  const upcoming: { opp: Opportunity; daysRemaining: number }[] = [];
  for (const opp of opportunities) {
    if (opp.deadline.kind !== 'known') {
      continue;
    }
    const targetMs = new Date(opp.deadline.at).getTime();
    if (Number.isNaN(targetMs) || targetMs < nowMs) {
      continue;
    }
    const daysRemaining = Math.ceil((targetMs - nowMs) / (1000 * 60 * 60 * 24));
    upcoming.push({ opp, daysRemaining });
  }

  upcoming.sort((a, b) => a.daysRemaining - b.daysRemaining);
  const sliced = upcoming.slice(0, Math.max(1, maxItems));

  return sliced.map((entry) => ({
    id: entry.opp.id,
    publisher: entry.opp.publisher,
    daysRemaining: entry.daysRemaining,
    dateLabel: `${entry.daysRemaining}d`,
  }));
}

/**
 * Compute 4 headline metrics for `EditorialStatBand` from the active catalog.
 */
export function buildEditorialStatBandItems(
  opportunities: readonly Opportunity[],
  locale: 'en' | 'zh-CN' = 'en',
): readonly StatBandItem[] {
  const isZh = locale === 'zh-CN';
  const total = opportunities.length;
  const openCount = opportunities.filter((o) => o.status === 'open').length;
  const feeFreeOpenCount = opportunities.filter(
    (o) => o.status === 'open' && o.fee.kind === 'known' && o.fee.amount === 0,
  ).length;
  const verifiedCount = opportunities.filter((o) => o.verificationStatus === 'verified').length;
  const simSubAllowedCount = opportunities.filter(
    (o) => o.simultaneousSubmissions === 'allowed' || o.simultaneousSubmissions === 'conditional',
  ).length;

  const pct = (count: number): string =>
    total === 0 ? '0%' : `${Math.round((count / total) * 100)}%`;

  return [
    {
      id: 'open-rate',
      label: isZh ? '当前开放刊物' : 'Open Markets',
      value: String(openCount),
      note: isZh ? `占总目录 ${pct(openCount)}` : `${pct(openCount)} of active catalog`,
    },
    {
      id: 'fee-free-open',
      label: isZh ? '免审稿费开放' : 'Fee-Free Open',
      value: String(feeFreeOpenCount),
      note: isZh ? '官方确认 $0 投稿费' : 'Verified $0 reading fee',
    },
    {
      id: 'verified-coverage',
      label: isZh ? '官方已核验率' : 'Verified Evidence',
      value: pct(verifiedCount),
      note: isZh
        ? `${verifiedCount}/${total} 条官方指南已核验`
        : `${verifiedCount}/${total} verified against official rules`,
    },
    {
      id: 'sim-sub-friendly',
      label: isZh ? '支持一稿多投' : 'Sim-Sub Friendly',
      value: pct(simSubAllowedCount),
      note: isZh
        ? `${simSubAllowedCount} 家允许或有条件允许`
        : `${simSubAllowedCount} allowed or conditional`,
    },
  ];
}

/**
 * Compute top genre distribution bars for `HorizontalBarChart`.
 */
export function buildGenreDistributionBars(
  opportunities: readonly Opportunity[],
  locale: 'en' | 'zh-CN' = 'en',
  limit = 6,
): readonly BarDatum[] {
  const isZh = locale === 'zh-CN';
  const counts = new Map<Genre, number>();

  for (const opp of opportunities) {
    for (const genre of opp.genres) {
      counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
  }

  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
  const tones: readonly ChartTone[] = ['accent', 'brass', 'info', 'ok', 'muted', 'warn'];

  return sorted.map(([genre, value], idx) => ({
    id: genre,
    label: isZh ? GENRE_LABELS_ZH[genre] : GENRE_LABELS_EN[genre],
    value,
    tone: tones[idx % tones.length] ?? 'accent',
  }));
}

/**
 * Compute fee-tier breakdown bars (Fee-Free, Paid, Unknown) for `HorizontalBarChart`.
 */
export function buildFeeTierDistribution(
  opportunities: readonly Opportunity[],
  locale: 'en' | 'zh-CN' = 'en',
): readonly BarDatum[] {
  const isZh = locale === 'zh-CN';
  let free = 0;
  let paid = 0;
  let unknown = 0;

  for (const opp of opportunities) {
    if (opp.fee.kind === 'unknown') {
      unknown += 1;
    } else if (opp.fee.amount === 0) {
      free += 1;
    } else {
      paid += 1;
    }
  }

  return [
    {
      id: 'fee-free',
      label: isZh ? '免费 ($0)' : 'Fee-Free ($0)',
      value: free,
      tone: 'ok',
    },
    {
      id: 'fee-paid',
      label: isZh ? '收费' : 'Paid Reading Fee',
      value: paid,
      tone: 'brass',
    },
    {
      id: 'fee-unknown',
      label: isZh ? '费用未知' : 'Fee Unstated',
      value: unknown,
      tone: 'muted',
    },
  ];
}
