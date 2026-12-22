/**
 * Deterministic Wave-Replacement Queue & Multi-Currency Budget Forecaster.
 *
 * Helps independent writers manage rolling submission queues:
 * - Recommends the next conflict-free replacement markets when a rejection
 *   or withdrawal frees a slot for a tracked work.
 * - Tracks multi-currency fee spend vs. planned spend against user-defined caps.
 * - Forecasts expected response dates for active pending submissions.
 */

import type { Opportunity } from '../domain/opportunity';
import { analyzeOpportunityRights } from '../rights/analyzer';
import { checkCandidateSubmissionSafety } from './conflictEngine';
import {
  ACTIVE_SUBMISSION_STATUSES,
  type SubmissionRecord,
  type TrackedWork,
  type TrackerState,
} from './types';

const MS_PER_DAY = 86_400_000;
const DEFAULT_EXPECTED_RESPONSE_DAYS = 90;

export interface BudgetCap {
  readonly currency: string;
  readonly maxAmount: number;
}

export interface CurrencyBudgetForecast {
  readonly currency: string;
  readonly spentAmount: number;
  readonly plannedCatalogFees: number;
  readonly projectedTotal: number;
  readonly capAmount: number | null;
  readonly remainingHeadroom: number | null;
  readonly overBudget: boolean;
}

export interface ResponseForecastItem {
  readonly submissionId: string;
  readonly workId: string;
  readonly workTitle: string;
  readonly publisherName: string;
  readonly submittedAt: string;
  readonly expectedResponseDays: number;
  readonly estimatedDecisionAt: string;
  readonly daysRemaining: number;
  readonly isOverdue: boolean;
}

export interface ReplacementMarketCandidate {
  readonly opportunityId: string;
  readonly publisher: string;
  readonly title: string;
  readonly officialSubmissionUrl: string;
  readonly priorityScore: number;
  readonly isFreeToSubmit: boolean;
  readonly deadlineDaysRemaining: number | null;
  readonly reasonsEn: readonly string[];
  readonly reasonsZh: readonly string[];
}

export interface WaveReplacementPlan {
  readonly workId: string;
  readonly workTitle: string;
  readonly activeSubmissionCount: number;
  readonly rejectedOrWithdrawnCount: number;
  readonly candidates: readonly ReplacementMarketCandidate[];
}

function addDaysIso(iso: string, days: number): string | null {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms + days * MS_PER_DAY).toISOString().slice(0, 10);
}

function diffDays(fromIso: string, toIso: string): number | null {
  const fromMs = Date.parse(fromIso);
  const toMs = Date.parse(toIso);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return null;
  return Math.ceil((toMs - fromMs) / MS_PER_DAY);
}

/**
 * Forecast multi-currency fee budgets across paid submissions and planned
 * catalog submissions, comparing against optional per-currency caps.
 */
export function computeBudgetForecast(
  state: TrackerState,
  opportunitiesById: ReadonlyMap<string, Opportunity>,
  caps: readonly BudgetCap[] = [],
): readonly CurrencyBudgetForecast[] {
  const spentByCurrency = new Map<string, number>();
  const plannedByCurrency = new Map<string, number>();
  const capByCurrency = new Map<string, number>();

  for (const cap of caps) {
    if (Number.isFinite(cap.maxAmount) && cap.maxAmount >= 0) {
      capByCurrency.set(cap.currency.toUpperCase(), cap.maxAmount);
    }
  }

  for (const sub of state.submissions) {
    if (
      sub.feePaidAmount !== undefined &&
      sub.feePaidAmount > 0 &&
      sub.feePaidCurrency !== undefined
    ) {
      const code = sub.feePaidCurrency.toUpperCase();
      spentByCurrency.set(code, (spentByCurrency.get(code) ?? 0) + sub.feePaidAmount);
    } else if (sub.status === 'planned') {
      const opp = opportunitiesById.get(sub.opportunityId);
      if (opp && opp.fee.kind === 'known' && opp.fee.amount > 0) {
        const code = opp.fee.currency.toUpperCase();
        plannedByCurrency.set(code, (plannedByCurrency.get(code) ?? 0) + opp.fee.amount);
      }
    }
  }

  const currencies = new Set<string>([
    ...spentByCurrency.keys(),
    ...plannedByCurrency.keys(),
    ...capByCurrency.keys(),
  ]);

  const rows: CurrencyBudgetForecast[] = [];
  for (const currency of [...currencies].sort()) {
    const spentAmount = Math.round((spentByCurrency.get(currency) ?? 0) * 100) / 100;
    const plannedCatalogFees = Math.round((plannedByCurrency.get(currency) ?? 0) * 100) / 100;
    const projectedTotal = Math.round((spentAmount + plannedCatalogFees) * 100) / 100;
    const capAmount = capByCurrency.get(currency) ?? null;
    const remainingHeadroom =
      capAmount !== null ? Math.round((capAmount - projectedTotal) * 100) / 100 : null;
    const overBudget = remainingHeadroom !== null && remainingHeadroom < 0;

    rows.push({
      currency,
      spentAmount,
      plannedCatalogFees,
      projectedTotal,
      capAmount,
      remainingHeadroom,
      overBudget,
    });
  }

  return rows;
}

/**
 * Forecast expected decision dates for all active submissions that have a
 * recorded `submittedAt` date.
 */
export function computeResponseForecast(
  state: TrackerState,
  asOfIso: string,
): readonly ResponseForecastItem[] {
  const workMap = new Map(state.works.map((w) => [w.id, w.title]));
  const items: ResponseForecastItem[] = [];

  for (const sub of state.submissions) {
    if (!ACTIVE_SUBMISSION_STATUSES.has(sub.status) || !sub.submittedAt) continue;
    const expectedDays = sub.expectedResponseDays ?? DEFAULT_EXPECTED_RESPONSE_DAYS;
    const estDate = addDaysIso(sub.submittedAt, expectedDays);
    if (!estDate) continue;
    const daysRemaining = diffDays(asOfIso, estDate);
    if (daysRemaining === null) continue;

    items.push({
      submissionId: sub.id,
      workId: sub.workId,
      workTitle: workMap.get(sub.workId) ?? sub.workId,
      publisherName: sub.publisherName,
      submittedAt: sub.submittedAt,
      expectedResponseDays: expectedDays,
      estimatedDecisionAt: estDate,
      daysRemaining,
      isOverdue: daysRemaining < 0,
    });
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/**
 * Build a deterministic Wave Replacement Queue for a given tracked work.
 *
 * Excludes markets where the work was already submitted (any status), markets
 * that are closed/paused, genre/word-count mismatches, AI-policy violations,
 * and markets that fail live simultaneous-submission conflict checks.
 */
export function buildWaveReplacementQueue(
  work: TrackedWork,
  state: TrackerState,
  opportunities: readonly Opportunity[],
  asOfIso: string,
  maxCandidates: number = 6,
): WaveReplacementPlan {
  const oppMap = new Map(opportunities.map((o) => [o.id, o]));
  const workSubs: SubmissionRecord[] = state.submissions.filter((s) => s.workId === work.id);
  const visitedOppIds = new Set(workSubs.map((s) => s.opportunityId));

  const activeSubmissionCount = workSubs.filter((s) =>
    ACTIVE_SUBMISSION_STATUSES.has(s.status),
  ).length;
  const rejectedOrWithdrawnCount = workSubs.filter(
    (s) => s.status === 'rejected' || s.status === 'withdrawn',
  ).length;

  const candidates: ReplacementMarketCandidate[] = [];

  for (const opp of opportunities) {
    if (visitedOppIds.has(opp.id)) continue;
    if (opp.status === 'closed' || opp.status === 'paused') continue;
    if (!opp.genres.includes(work.genre)) continue;

    if (opp.wordCount.kind === 'known') {
      if (opp.wordCount.min !== null && work.wordCount < opp.wordCount.min) continue;
      if (opp.wordCount.max !== null && work.wordCount > opp.wordCount.max) continue;
    }

    if (opp.aiPolicy.status === 'disallowed' && work.aiDisclosure === 'assisted_drafting') {
      continue;
    }

    if (
      work.previouslyPublished &&
      opp.previouslyPublished.kind === 'known' &&
      opp.previouslyPublished.value === false
    ) {
      continue;
    }

    const safety = checkCandidateSubmissionSafety(state, work.id, opp, oppMap, asOfIso);
    if (!safety.canSubmitSafely) continue;

    let priorityScore = 50;
    const reasonsEn: string[] = [];
    const reasonsZh: string[] = [];

    if (opp.verificationStatus === 'verified') {
      priorityScore += 15;
      reasonsEn.push('Verified open guidelines');
      reasonsZh.push('官方指南已核验开放');
    }

    const isFreeToSubmit = opp.fee.kind === 'known' && opp.fee.amount === 0;
    if (isFreeToSubmit) {
      priorityScore += 15;
      reasonsEn.push('No reading fee');
      reasonsZh.push('免审稿费');
    } else if (opp.fee.kind === 'known' && opp.fee.amount > 0) {
      reasonsEn.push(`Reading fee: ${opp.fee.currency} ${opp.fee.amount}`);
      reasonsZh.push(`审稿费：${opp.fee.currency} ${opp.fee.amount}`);
    }

    if (opp.simultaneousSubmissions === 'allowed') {
      priorityScore += 10;
      reasonsEn.push('Simultaneous submissions allowed');
      reasonsZh.push('允许一稿多投');
    }

    const rights = analyzeOpportunityRights(opp);
    if (rights.overallRisk === 'author_friendly') {
      priorityScore += 10;
      reasonsEn.push('Author-friendly rights posture');
      reasonsZh.push('版权条款对作者友好');
    } else if (rights.overallRisk === 'high_caution') {
      priorityScore -= 10;
      reasonsEn.push('High-caution rights — review before signing');
      reasonsZh.push('版权需高度警惕，签约前请细读');
    }

    let deadlineDaysRemaining: number | null = null;
    if (opp.deadline.kind === 'known') {
      const rem = diffDays(asOfIso, opp.deadline.at);
      if (rem !== null) {
        if (rem < 0) continue; // Expired deadline
        deadlineDaysRemaining = rem;
        if (rem <= 21) {
          priorityScore += 12;
          reasonsEn.push(`Closing soon (${rem}d left)`);
          reasonsZh.push(`即将截稿（剩余 ${rem} 天）`);
        }
      }
    }

    candidates.push({
      opportunityId: opp.id,
      publisher: opp.publisher,
      title: opp.title,
      officialSubmissionUrl: opp.officialSubmissionUrl,
      priorityScore,
      isFreeToSubmit,
      deadlineDaysRemaining,
      reasonsEn,
      reasonsZh,
    });
  }

  candidates.sort((a, b) => {
    if (b.priorityScore !== a.priorityScore) return b.priorityScore - a.priorityScore;
    if (a.deadlineDaysRemaining !== null && b.deadlineDaysRemaining !== null) {
      return a.deadlineDaysRemaining - b.deadlineDaysRemaining;
    }
    return a.publisher.localeCompare(b.publisher);
  });

  return {
    workId: work.id,
    workTitle: work.title,
    activeSubmissionCount,
    rejectedOrWithdrawnCount,
    candidates: candidates.slice(0, Math.max(1, maxCandidates)),
  };
}
