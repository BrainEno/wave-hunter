/**
 * Explainable, Evidence-Grounded Literary Market Fit Scoring Engine.
 *
 * Ranks catalog opportunities for a given work metadata profile using 7
 * transparent, deterministic scoring factors (zero black-box heuristics).
 * Every factor carries bilingual explanations grounded in verified catalog rules.
 */

import type { Opportunity } from '../domain/opportunity';
import { analyzeOpportunityRights } from '../rights/analyzer';
import type { TrackedWork } from '../tracker/types';

export type FitTier = 'strong_fit' | 'viable_verify' | 'stretch_or_caution' | 'not_recommended';

export interface FitFactorBreakdown {
  readonly factorId:
    | 'status_verification'
    | 'genre_match'
    | 'word_count'
    | 'reading_fee'
    | 'simultaneous'
    | 'rights_posture'
    | 'ai_policy';
  readonly points: number;
  readonly maxPoints: number;
  readonly hardBlock: boolean;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly detailEn: string;
  readonly detailZh: string;
}

export interface MarketFitScore {
  readonly opportunityId: string;
  readonly publisher: string;
  readonly title: string;
  readonly officialSubmissionUrl: string;
  readonly totalScore: number;
  readonly maxScore: 100;
  readonly tier: FitTier;
  readonly hasHardBlock: boolean;
  readonly factors: readonly FitFactorBreakdown[];
}

export interface FitPreferences {
  readonly preferFeeFree?: boolean;
  readonly requireSimultaneousAllowed?: boolean;
}

/** Score a single opportunity against a work profile across 7 transparent dimensions. */
export function scoreOpportunityFit(
  work: TrackedWork,
  opportunity: Opportunity,
  preferences: FitPreferences = {},
): MarketFitScore {
  const factors: FitFactorBreakdown[] = [];

  // 1. Open & verification status (max 20)
  if (opportunity.status === 'closed' || opportunity.status === 'paused') {
    factors.push({
      factorId: 'status_verification',
      points: 0,
      maxPoints: 20,
      hardBlock: true,
      labelEn: 'Window & verification',
      labelZh: '开放状态与核验度',
      detailEn: `Currently ${opportunity.status}.`,
      detailZh: `当前处于${opportunity.status === 'closed' ? '关闭' : '暂停'}状态。`,
    });
  } else if (opportunity.status === 'open' && opportunity.verificationStatus === 'verified') {
    factors.push({
      factorId: 'status_verification',
      points: 20,
      maxPoints: 20,
      hardBlock: false,
      labelEn: 'Window & verification',
      labelZh: '开放状态与核验度',
      detailEn: 'Verified open against official guidelines.',
      detailZh: '已核验处于官方开放投稿期。',
    });
  } else {
    factors.push({
      factorId: 'status_verification',
      points: 10,
      maxPoints: 20,
      hardBlock: false,
      labelEn: 'Window & verification',
      labelZh: '开放状态与核验度',
      detailEn: `Status "${opportunity.status}" / verification "${opportunity.verificationStatus}" — re-check official page.`,
      detailZh: `状态“${opportunity.status}” / 核验“${opportunity.verificationStatus}”，投稿前需复核官网。`,
    });
  }

  // 2. Genre fit (max 20)
  const genreMatch = opportunity.genres.includes(work.genre);
  factors.push({
    factorId: 'genre_match',
    points: genreMatch ? 20 : 0,
    maxPoints: 20,
    hardBlock: !genreMatch,
    labelEn: 'Genre alignment',
    labelZh: '体裁匹配度',
    detailEn: genreMatch
      ? `Accepts ${work.genre}.`
      : `Does not list ${work.genre} (accepts ${opportunity.genres.join(', ')}).`,
    detailZh: genreMatch
      ? `明确征集 ${work.genre} 体裁。`
      : `不接受 ${work.genre}（仅接受 ${opportunity.genres.join('、')}）。`,
  });

  // 3. Word count fit (max 15)
  if (opportunity.wordCount.kind === 'unknown') {
    factors.push({
      factorId: 'word_count',
      points: 8,
      maxPoints: 15,
      hardBlock: false,
      labelEn: 'Word count limit',
      labelZh: '字数区间适配',
      detailEn: 'Word count limit unstated — confirm on official page.',
      detailZh: '官方未明示字数上限/下限，请人工确认。',
    });
  } else {
    const min = opportunity.wordCount.min;
    const max = opportunity.wordCount.max;
    const ok = (min === null || work.wordCount >= min) && (max === null || work.wordCount <= max);
    factors.push({
      factorId: 'word_count',
      points: ok ? 15 : 0,
      maxPoints: 15,
      hardBlock: !ok,
      labelEn: 'Word count limit',
      labelZh: '字数区间适配',
      detailEn: ok
        ? `${work.wordCount} words fits within ${min ?? 'no min'}–${max ?? 'no max'}.`
        : `${work.wordCount} words is outside ${min ?? 'no min'}–${max ?? 'no max'}.`,
      detailZh: ok
        ? `${work.wordCount} 词符合 ${min ?? '不限'}–${max ?? '不限'} 词区间。`
        : `${work.wordCount} 词超出 ${min ?? '不限'}–${max ?? '不限'} 词限制。`,
    });
  }

  // 4. Reading fee friendliness (max 15)
  if (opportunity.fee.kind === 'known' && opportunity.fee.amount === 0) {
    factors.push({
      factorId: 'reading_fee',
      points: 15,
      maxPoints: 15,
      hardBlock: false,
      labelEn: 'Reading fee',
      labelZh: '审稿费友好度',
      detailEn: 'Free to submit ($0).',
      detailZh: '免费投稿，无审稿费。',
    });
  } else if (opportunity.fee.kind === 'known' && opportunity.fee.amount > 0) {
    const lowFee = opportunity.fee.amount <= 5;
    const pts = preferences.preferFeeFree ? (lowFee ? 5 : 2) : lowFee ? 10 : 6;
    factors.push({
      factorId: 'reading_fee',
      points: pts,
      maxPoints: 15,
      hardBlock: false,
      labelEn: 'Reading fee',
      labelZh: '审稿费友好度',
      detailEn: `Requires ${opportunity.fee.currency} ${opportunity.fee.amount} reading fee.`,
      detailZh: `需支付 ${opportunity.fee.currency} ${opportunity.fee.amount} 审稿费。`,
    });
  } else {
    factors.push({
      factorId: 'reading_fee',
      points: 6,
      maxPoints: 15,
      hardBlock: false,
      labelEn: 'Reading fee',
      labelZh: '审稿费友好度',
      detailEn: 'Fee policy unstated — verify before submitting.',
      detailZh: '审稿费政策未明示，请核对官网。',
    });
  }

  // 5. Simultaneous submissions (max 10)
  if (opportunity.simultaneousSubmissions === 'allowed') {
    factors.push({
      factorId: 'simultaneous',
      points: 10,
      maxPoints: 10,
      hardBlock: false,
      labelEn: 'Simultaneous submissions',
      labelZh: '一稿多投友好度',
      detailEn: 'Explicitly allows simultaneous submissions.',
      detailZh: '明确允许一稿多投。',
    });
  } else if (opportunity.simultaneousSubmissions === 'disallowed') {
    factors.push({
      factorId: 'simultaneous',
      points: 2,
      maxPoints: 10,
      hardBlock: preferences.requireSimultaneousAllowed === true,
      labelEn: 'Simultaneous submissions',
      labelZh: '一稿多投友好度',
      detailEn: 'Prohibits simultaneous submissions (exclusive reading period).',
      detailZh: '禁止一稿多投（审稿期内须独家等待）。',
    });
  } else {
    factors.push({
      factorId: 'simultaneous',
      points: 5,
      maxPoints: 10,
      hardBlock: false,
      labelEn: 'Simultaneous submissions',
      labelZh: '一稿多投友好度',
      detailEn: 'Simultaneous policy unstated — treat conservatively.',
      detailZh: '一稿多投政策未明示，建议保守对待。',
    });
  }

  // 6. Rights posture (max 10)
  const rights = analyzeOpportunityRights(opportunity);
  const rightsPoints =
    rights.overallRisk === 'author_friendly'
      ? 10
      : rights.overallRisk === 'standard_caution'
        ? 7
        : rights.overallRisk === 'unknown_unverified'
          ? 5
          : 2;
  factors.push({
    factorId: 'rights_posture',
    points: rightsPoints,
    maxPoints: 10,
    hardBlock: false,
    labelEn: 'Rights posture',
    labelZh: '版权友好度',
    detailEn: rights.writerSummaryEn,
    detailZh: rights.writerSummaryZh,
  });

  // 7. AI policy compatibility (max 10)
  const aiBlocked =
    opportunity.aiPolicy.status === 'disallowed' && work.aiDisclosure === 'assisted_drafting';
  factors.push({
    factorId: 'ai_policy',
    points: aiBlocked ? 0 : opportunity.aiPolicy.status === 'unknown' ? 6 : 10,
    maxPoints: 10,
    hardBlock: aiBlocked,
    labelEn: 'AI policy clarity',
    labelZh: 'AI 政策兼容性',
    detailEn: aiBlocked
      ? 'AI-assisted drafting conflicts with publisher AI ban.'
      : `Publisher AI policy: ${opportunity.aiPolicy.status}.`,
    detailZh: aiBlocked
      ? '作品包含 AI 辅助起草，与该刊禁止 AI 政策冲突。'
      : `出版商 AI 政策：${opportunity.aiPolicy.status}。`,
  });

  const totalScore = factors.reduce((sum, f) => sum + f.points, 0);
  const hasHardBlock = factors.some((f) => f.hardBlock);

  let tier: FitTier;
  if (hasHardBlock) {
    tier = 'not_recommended';
  } else if (totalScore >= 80) {
    tier = 'strong_fit';
  } else if (totalScore >= 60) {
    tier = 'viable_verify';
  } else {
    tier = 'stretch_or_caution';
  }

  return {
    opportunityId: opportunity.id,
    publisher: opportunity.publisher,
    title: opportunity.title,
    officialSubmissionUrl: opportunity.officialSubmissionUrl,
    totalScore,
    maxScore: 100,
    tier,
    hasHardBlock,
    factors,
  };
}

/** Score and deterministically rank all catalog opportunities for a given work. */
export function rankCatalogMarketsForWork(
  work: TrackedWork,
  opportunities: readonly Opportunity[],
  preferences: FitPreferences = {},
): readonly MarketFitScore[] {
  return opportunities
    .map((opp) => scoreOpportunityFit(work, opp, preferences))
    .sort((a, b) => {
      if (a.hasHardBlock !== b.hasHardBlock) return a.hasHardBlock ? 1 : -1;
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return a.publisher.localeCompare(b.publisher);
    });
}
