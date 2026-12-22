/**
 * Deterministic Writer's Annual Submission Review & Portfolio Audit Generator.
 *
 * Aggregates a calendar year (or all-time) of browser-local submission metadata
 * into a structured JSON (`wavehunter-annual-review/v1`) and bilingual Markdown
 * report covering monthly cadence, response-time buckets, genre funnels,
 * fee totals by currency, and upcoming rights reversion dates.
 *
 * PRIVACY INVARIANT: Strictly metadata-only (`manuscriptTextIncluded: false`).
 */

import { GENRES, type Genre } from '../domain/opportunity';
import { assertNoManuscriptInExport } from '../export/dossierExporter';
import type { Locale } from '../i18n/types';
import { ACTIVE_SUBMISSION_STATUSES, type SubmissionRecord, type TrackerState } from './types';

export const ANNUAL_REVIEW_SCHEMA = 'wavehunter-annual-review/v1' as const;
const MS_PER_DAY = 86_400_000;

export interface MonthlyCadenceBucket {
  readonly month: string; // YYYY-MM or MM
  readonly submittedCount: number;
  readonly acceptedCount: number;
  readonly rejectedCount: number;
}

export interface ResponseLatencyBuckets {
  readonly under30Days: number;
  readonly days30To60: number;
  readonly days60To90: number;
  readonly days90To180: number;
  readonly over180Days: number;
}

export interface PublisherFrequencyItem {
  readonly publisherName: string;
  readonly submissionCount: number;
  readonly acceptedCount: number;
}

export interface ReversionScheduleItem {
  readonly workId: string;
  readonly workTitle: string;
  readonly publisherName: string;
  readonly rightsExclusivityUntil: string;
}

export interface AnnualSubmissionReview {
  readonly schema: typeof ANNUAL_REVIEW_SCHEMA;
  readonly generatedAt: string;
  readonly manuscriptTextIncluded: false;
  readonly yearFilter: number | 'all';
  readonly totalWorksTracked: number;
  readonly totalSubmissions: number;
  readonly activeCount: number;
  readonly acceptedCount: number;
  readonly shortlistedOrRnRCount: number;
  readonly rejectedCount: number;
  readonly withdrawnCount: number;
  readonly decidedCount: number;
  readonly acceptanceRatePercent: number | null;
  readonly monthlyCadence: readonly MonthlyCadenceBucket[];
  readonly responseLatency: ResponseLatencyBuckets;
  readonly genreBreakdown: Readonly<Record<Genre, number>>;
  readonly feesByCurrency: readonly {
    readonly currency: string;
    readonly totalPaid: number;
    readonly paidCount: number;
    readonly avgFeePerPaid: number;
  }[];
  readonly topPublishers: readonly PublisherFrequencyItem[];
  readonly upcomingReversions: readonly ReversionScheduleItem[];
}

function extractYear(iso: string | undefined): number | null {
  if (!iso || iso.length < 4) return null;
  const year = Number.parseInt(iso.slice(0, 4), 10);
  return Number.isInteger(year) ? year : null;
}

function daysBetween(startIso: string, endIso: string): number | null {
  const a = Date.parse(startIso);
  const b = Date.parse(endIso);
  if (Number.isNaN(a) || Number.isNaN(b) || b < a) return null;
  return Math.round((b - a) / MS_PER_DAY);
}

/** Build a deterministic annual (or all-time) writer submission review. */
export function buildAnnualSubmissionReview(
  state: TrackerState,
  yearFilter: number | 'all',
  generatedAtIso: string,
): AnnualSubmissionReview {
  const workById = new Map(state.works.map((w) => [w.id, w]));

  const filteredSubs: SubmissionRecord[] =
    yearFilter === 'all'
      ? [...state.submissions]
      : state.submissions.filter((sub) => {
          const refYear = extractYear(sub.submittedAt) ?? extractYear(sub.createdAt);
          return refYear === yearFilter;
        });

  let activeCount = 0;
  let acceptedCount = 0;
  let shortlistedOrRnRCount = 0;
  let rejectedCount = 0;
  let withdrawnCount = 0;

  const monthMap = new Map<
    string,
    { submittedCount: number; acceptedCount: number; rejectedCount: number }
  >();
  if (typeof yearFilter === 'number') {
    for (let m = 1; m <= 12; m++) {
      const key = `${yearFilter}-${String(m).padStart(2, '0')}`;
      monthMap.set(key, { submittedCount: 0, acceptedCount: 0, rejectedCount: 0 });
    }
  }

  let under30Days = 0;
  let days30To60 = 0;
  let days60To90 = 0;
  let days90To180 = 0;
  let over180Days = 0;

  const genreCounts: Record<Genre, number> = {
    fiction: 0,
    poetry: 0,
    nonfiction: 0,
    translation: 0,
    flash: 0,
    speculative: 0,
    literary: 0,
  };

  const feeMap = new Map<string, { total: number; count: number }>();
  const pubMap = new Map<string, { count: number; accepted: number }>();
  const reversions: ReversionScheduleItem[] = [];

  for (const sub of filteredSubs) {
    if (ACTIVE_SUBMISSION_STATUSES.has(sub.status)) activeCount += 1;
    if (sub.status === 'accepted') acceptedCount += 1;
    if (sub.status === 'shortlisted') {
      shortlistedOrRnRCount += 1;
    }
    if (sub.status === 'rejected') rejectedCount += 1;
    if (sub.status === 'withdrawn') withdrawnCount += 1;

    const work = workById.get(sub.workId);
    if (work && GENRES.includes(work.genre)) {
      genreCounts[work.genre] += 1;
    }

    // Monthly cadence
    const refIso = sub.submittedAt ?? sub.createdAt;
    if (refIso.length >= 7) {
      const ym = refIso.slice(0, 7);
      const bucket = monthMap.get(ym) ?? {
        submittedCount: 0,
        acceptedCount: 0,
        rejectedCount: 0,
      };
      bucket.submittedCount += 1;
      if (sub.status === 'accepted') bucket.acceptedCount += 1;
      if (sub.status === 'rejected') bucket.rejectedCount += 1;
      monthMap.set(ym, bucket);
    }

    // Response latency buckets
    if (sub.submittedAt && sub.decidedAt) {
      const elapsed = daysBetween(sub.submittedAt, sub.decidedAt);
      if (elapsed !== null) {
        if (elapsed < 30) under30Days += 1;
        else if (elapsed < 60) days30To60 += 1;
        else if (elapsed < 90) days60To90 += 1;
        else if (elapsed < 180) days90To180 += 1;
        else over180Days += 1;
      }
    }

    // Fee ledger
    if (
      sub.feePaidAmount !== undefined &&
      sub.feePaidAmount > 0 &&
      sub.feePaidCurrency !== undefined
    ) {
      const code = sub.feePaidCurrency.toUpperCase();
      const entry = feeMap.get(code) ?? { total: 0, count: 0 };
      entry.total += sub.feePaidAmount;
      entry.count += 1;
      feeMap.set(code, entry);
    }

    // Publisher frequency
    const pub = pubMap.get(sub.publisherName) ?? { count: 0, accepted: 0 };
    pub.count += 1;
    if (sub.status === 'accepted') pub.accepted += 1;
    pubMap.set(sub.publisherName, pub);

    // Rights reversion dates
    if (sub.status === 'accepted' && sub.rightsExclusivityUntil) {
      reversions.push({
        workId: sub.workId,
        workTitle: work?.title ?? sub.workId,
        publisherName: sub.publisherName,
        rightsExclusivityUntil: sub.rightsExclusivityUntil,
      });
    }
  }

  const decidedCount = acceptedCount + rejectedCount;
  const acceptanceRatePercent =
    decidedCount > 0 ? Math.round((acceptedCount / decidedCount) * 1000) / 10 : null;

  const monthlyCadence: MonthlyCadenceBucket[] = [...monthMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, data]) => ({
      month,
      submittedCount: data.submittedCount,
      acceptedCount: data.acceptedCount,
      rejectedCount: data.rejectedCount,
    }));

  const feesByCurrency = [...feeMap.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([currency, data]) => ({
      currency,
      totalPaid: Math.round(data.total * 100) / 100,
      paidCount: data.count,
      avgFeePerPaid: Math.round((data.total / data.count) * 100) / 100,
    }));

  const topPublishers: PublisherFrequencyItem[] = [...pubMap.entries()]
    .map(([publisherName, data]) => ({
      publisherName,
      submissionCount: data.count,
      acceptedCount: data.accepted,
    }))
    .sort((a, b) =>
      b.submissionCount !== a.submissionCount
        ? b.submissionCount - a.submissionCount
        : a.publisherName.localeCompare(b.publisherName),
    )
    .slice(0, 10);

  reversions.sort((a, b) => a.rightsExclusivityUntil.localeCompare(b.rightsExclusivityUntil));

  const review: AnnualSubmissionReview = {
    schema: ANNUAL_REVIEW_SCHEMA,
    generatedAt: generatedAtIso,
    manuscriptTextIncluded: false,
    yearFilter,
    totalWorksTracked: state.works.length,
    totalSubmissions: filteredSubs.length,
    activeCount,
    acceptedCount,
    shortlistedOrRnRCount,
    rejectedCount,
    withdrawnCount,
    decidedCount,
    acceptanceRatePercent,
    monthlyCadence,
    responseLatency: {
      under30Days,
      days30To60,
      days60To90,
      days90To180,
      over180Days,
    },
    genreBreakdown: genreCounts,
    feesByCurrency,
    topPublishers,
    upcomingReversions: reversions,
  };

  assertNoManuscriptInExport(review, 'annualReview');
  return review;
}

/** Export the Annual Submission Review as pretty JSON (privacy-checked). */
export function exportAnnualReviewJson(review: AnnualSubmissionReview): string {
  assertNoManuscriptInExport(review, 'annualReview');
  return JSON.stringify(review, null, 2);
}

/** Render a bilingual Markdown Year-in-Review report. */
export function exportAnnualReviewMarkdown(
  review: AnnualSubmissionReview,
  locale: Locale = 'en',
): string {
  assertNoManuscriptInExport(review, 'annualReview');
  const isZh = locale === 'zh-CN';
  const periodLabel =
    review.yearFilter === 'all' ? (isZh ? '全部历史记录' : 'All-Time') : String(review.yearFilter);

  const lines: string[] = [];
  lines.push(
    isZh
      ? `# WaveHunter 写作者投稿年度复盘报告（${periodLabel}）`
      : `# WaveHunter Literary Submission Review (${periodLabel})`,
  );
  lines.push('');
  lines.push(isZh ? `- 生成时间：${review.generatedAt}` : `- Generated at: ${review.generatedAt}`);
  lines.push(
    isZh
      ? '- 稿件正文包含状态：`false`（纯元数据统计）'
      : '- Manuscript text included: `false` (metadata-only report)',
  );
  lines.push('');
  lines.push(isZh ? '## 核心数据总览' : '## Portfolio Summary');
  lines.push('');
  lines.push(
    isZh
      ? `- 追踪作品数：${review.totalWorksTracked} 部`
      : `- Works tracked: ${review.totalWorksTracked}`,
  );
  lines.push(
    isZh
      ? `- 总投稿次数：${review.totalSubmissions} 次（在审 ${review.activeCount} / 录用 ${review.acceptedCount} / 入围或 R&R ${review.shortlistedOrRnRCount} / 拒稿 ${review.rejectedCount} / 撤稿 ${review.withdrawnCount}）`
      : `- Total submissions: ${review.totalSubmissions} (${review.activeCount} active / ${review.acceptedCount} accepted / ${review.shortlistedOrRnRCount} shortlisted or R&R / ${review.rejectedCount} rejected / ${review.withdrawnCount} withdrawn)`,
  );
  lines.push(
    isZh
      ? `- 录用率（已出结果）：${review.acceptanceRatePercent !== null ? `${review.acceptanceRatePercent}%` : '暂无数据'}`
      : `- Acceptance rate (decided): ${review.acceptanceRatePercent !== null ? `${review.acceptanceRatePercent}%` : 'N/A'}`,
  );
  lines.push('');

  lines.push(isZh ? '## 审稿费支出汇总' : '## Reading Fee Ledger');
  lines.push('');
  if (review.feesByCurrency.length === 0) {
    lines.push(isZh ? '- 期间无付费投稿记录。' : '- No paid submissions recorded in this period.');
  } else {
    for (const f of review.feesByCurrency) {
      lines.push(
        isZh
          ? `- **${f.currency} ${f.totalPaid.toFixed(2)}**（共 ${f.paidCount} 笔，均价 ${f.currency} ${f.avgFeePerPaid.toFixed(2)}）`
          : `- **${f.currency} ${f.totalPaid.toFixed(2)}** (${f.paidCount} paid, avg ${f.currency} ${f.avgFeePerPaid.toFixed(2)})`,
      );
    }
  }
  lines.push('');

  lines.push(isZh ? '## 审稿回复周期分布' : '## Response Latency Distribution');
  lines.push('');
  lines.push(`- < 30d: ${review.responseLatency.under30Days}`);
  lines.push(`- 30–59d: ${review.responseLatency.days30To60}`);
  lines.push(`- 60–89d: ${review.responseLatency.days60To90}`);
  lines.push(`- 90–179d: ${review.responseLatency.days90To180}`);
  lines.push(`- 180d+: ${review.responseLatency.over180Days}`);
  lines.push('');

  if (review.upcomingReversions.length > 0) {
    lines.push(isZh ? '## 录用作品版权回归日程' : '## Rights Reversion Schedule');
    lines.push('');
    for (const rev of review.upcomingReversions) {
      lines.push(`- ${rev.rightsExclusivityUntil}: **${rev.workTitle}** (${rev.publisherName})`);
    }
    lines.push('');
  }

  return lines.join('\n');
}
