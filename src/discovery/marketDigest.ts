/**
 * Deterministic Bilingual Market Digest & Deadline Radar Generator.
 *
 * Groups scored catalog markets for a writer's work profile into actionable
 * buckets (Closing Within 30 Days, Top Fee-Free Open Markets, Simultaneous-Friendly
 * Markets, and Markets Requiring Manual Verification) and exports bilingual Markdown
 * or JSON (`wavehunter-market-digest/v1`) with zero manuscript text.
 */

import type { Opportunity } from '../domain/opportunity';
import { assertNoManuscriptInExport } from '../export/dossierExporter';
import type { Locale } from '../i18n/types';
import type { TrackedWork } from '../tracker/types';
import { rankCatalogMarketsForWork, type FitPreferences, type MarketFitScore } from './marketScore';

export const MARKET_DIGEST_SCHEMA = 'wavehunter-market-digest/v1' as const;
const MS_PER_DAY = 86_400_000;

export interface MarketDigestBucketEntry {
  readonly opportunityId: string;
  readonly publisher: string;
  readonly title: string;
  readonly officialSubmissionUrl: string;
  readonly totalScore: number;
  readonly daysUntilDeadline: number | null;
}

export interface MarketDigest {
  readonly schema: typeof MARKET_DIGEST_SCHEMA;
  readonly generatedAt: string;
  readonly manuscriptTextIncluded: false;
  readonly workTitle: string;
  readonly workGenre: string;
  readonly workWordCount: number;
  readonly totalCatalogSize: number;
  readonly closingSoon: readonly MarketDigestBucketEntry[];
  readonly topFeeFree: readonly MarketDigestBucketEntry[];
  readonly simultaneousFriendly: readonly MarketDigestBucketEntry[];
  readonly needsVerification: readonly MarketDigestBucketEntry[];
}

function toEntry(
  score: MarketFitScore,
  opp: Opportunity,
  asOfIso: string,
): MarketDigestBucketEntry {
  let daysUntilDeadline: number | null = null;
  if (opp.deadline.kind === 'known') {
    const diff = Math.ceil((Date.parse(opp.deadline.at) - Date.parse(asOfIso)) / MS_PER_DAY);
    if (!Number.isNaN(diff)) daysUntilDeadline = diff;
  }
  return {
    opportunityId: score.opportunityId,
    publisher: score.publisher,
    title: score.title,
    officialSubmissionUrl: score.officialSubmissionUrl,
    totalScore: score.totalScore,
    daysUntilDeadline,
  };
}

/** Build a deterministic Market Digest for a given work and catalog. */
export function buildMarketDigest(
  work: TrackedWork,
  opportunities: readonly Opportunity[],
  asOfIso: string,
  preferences: FitPreferences = {},
): MarketDigest {
  const oppMap = new Map(opportunities.map((o) => [o.id, o]));
  const ranked = rankCatalogMarketsForWork(work, opportunities, preferences);
  const eligible = ranked.filter((s) => !s.hasHardBlock);

  const closingSoon: MarketDigestBucketEntry[] = [];
  const topFeeFree: MarketDigestBucketEntry[] = [];
  const simultaneousFriendly: MarketDigestBucketEntry[] = [];
  const needsVerification: MarketDigestBucketEntry[] = [];

  for (const score of eligible) {
    const opp = oppMap.get(score.opportunityId);
    if (!opp) continue;
    const entry = toEntry(score, opp, asOfIso);

    if (
      entry.daysUntilDeadline !== null &&
      entry.daysUntilDeadline >= 0 &&
      entry.daysUntilDeadline <= 30
    ) {
      closingSoon.push(entry);
    }

    if (opp.fee.kind === 'known' && opp.fee.amount === 0 && opp.status === 'open') {
      topFeeFree.push(entry);
    }

    if (opp.simultaneousSubmissions === 'allowed') {
      simultaneousFriendly.push(entry);
    }

    if (opp.verificationStatus !== 'verified' || opp.status === 'unknown') {
      needsVerification.push(entry);
    }
  }

  closingSoon.sort((a, b) => (a.daysUntilDeadline ?? 999) - (b.daysUntilDeadline ?? 999));

  const digest: MarketDigest = {
    schema: MARKET_DIGEST_SCHEMA,
    generatedAt: asOfIso,
    manuscriptTextIncluded: false,
    workTitle: work.title,
    workGenre: work.genre,
    workWordCount: work.wordCount,
    totalCatalogSize: opportunities.length,
    closingSoon: closingSoon.slice(0, 8),
    topFeeFree: topFeeFree.slice(0, 8),
    simultaneousFriendly: simultaneousFriendly.slice(0, 8),
    needsVerification: needsVerification.slice(0, 8),
  };

  assertNoManuscriptInExport(digest, 'marketDigest');
  return digest;
}

/** Render a bilingual Markdown Market Digest. */
export function exportMarketDigestMarkdown(digest: MarketDigest, locale: Locale = 'en'): string {
  assertNoManuscriptInExport(digest, 'marketDigest');
  const isZh = locale === 'zh-CN';
  const lines: string[] = [];

  lines.push(
    isZh
      ? `# WaveHunter 定制投稿机会简报 —《${digest.workTitle}》`
      : `# WaveHunter Market Digest — "${digest.workTitle}"`,
  );
  lines.push('');
  lines.push(
    isZh
      ? `- 作品体裁：${digest.workGenre} | 词数：${digest.workWordCount} | 生成时间：${digest.generatedAt}`
      : `- Genre: ${digest.workGenre} | Words: ${digest.workWordCount} | Generated: ${digest.generatedAt}`,
  );
  lines.push('');

  const appendSection = (
    heading: string,
    emptyText: string,
    items: readonly MarketDigestBucketEntry[],
  ) => {
    lines.push(`## ${heading}`);
    lines.push('');
    if (items.length === 0) {
      lines.push(`- ${emptyText}`);
    } else {
      for (const item of items) {
        const dl =
          item.daysUntilDeadline !== null
            ? isZh
              ? `（剩余 ${item.daysUntilDeadline} 天）`
              : ` (${item.daysUntilDeadline}d left)`
            : '';
        lines.push(
          `- **${item.publisher}** — ${item.title} [${item.totalScore}/100]${dl} — ${item.officialSubmissionUrl}`,
        );
      }
    }
    lines.push('');
  };

  appendSection(
    isZh ? '30 天内临近截稿' : 'Closing Within 30 Days',
    isZh ? '暂无 30 天内截稿的适配刊物。' : 'No matching markets closing within 30 days.',
    digest.closingSoon,
  );
  appendSection(
    isZh ? '免审稿费高适配开放刊物' : 'Top Fee-Free Open Markets',
    isZh ? '暂无免审稿费开放刊物。' : 'No fee-free open markets matched.',
    digest.topFeeFree,
  );
  appendSection(
    isZh ? '支持一稿多投刊物' : 'Simultaneous-Submission Friendly Markets',
    isZh ? '暂无明确允许一稿多投的适配刊物。' : 'No simultaneous-friendly markets matched.',
    digest.simultaneousFriendly,
  );
  appendSection(
    isZh ? '需人工核实官网的最新机会' : 'Markets Requiring Manual Verification',
    isZh ? '全部适配刊物均已核验。' : 'All matching markets are verified.',
    digest.needsVerification,
  );

  return lines.join('\n');
}
