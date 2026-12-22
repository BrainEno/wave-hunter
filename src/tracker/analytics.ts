/**
 * Deterministic Submission Analytics, Budget Ledger & Deadline Radar.
 *
 * Pure functions over TrackerState + catalog opportunities; zero side effects.
 */

import { GENRES, type Genre, type Opportunity } from '../domain/opportunity';
import {
  ACTIVE_SUBMISSION_STATUSES,
  SUBMISSION_STATUSES,
  type CurrencyFeeSummary,
  type ResponseTimeStats,
  type SubmissionStatus,
  type TrackerAnalytics,
  type TrackerState,
  type UpcomingDeadlineItem,
} from './types';

const MS_PER_DAY = 86_400_000;

function computeMedian(sortedNumbers: readonly number[]): number | null {
  if (sortedNumbers.length === 0) return null;
  const mid = Math.floor(sortedNumbers.length / 2);
  if (sortedNumbers.length % 2 === 1) {
    return sortedNumbers[mid]!;
  }
  return Math.round(((sortedNumbers[mid - 1]! + sortedNumbers[mid]!) / 2) * 10) / 10;
}

/** Compute response-time statistics across decided submissions with both submittedAt and decidedAt. */
export function computeResponseTimeStats(state: TrackerState): ResponseTimeStats {
  const durations: number[] = [];
  for (const sub of state.submissions) {
    if (sub.submittedAt === undefined || sub.decidedAt === undefined) continue;
    const start = Date.parse(sub.submittedAt);
    const end = Date.parse(sub.decidedAt);
    if (Number.isNaN(start) || Number.isNaN(end) || end < start) continue;
    durations.push(Math.floor((end - start) / MS_PER_DAY));
  }

  if (durations.length === 0) {
    return { sampleSize: 0, minDays: null, medianDays: null, meanDays: null, maxDays: null };
  }

  durations.sort((a, b) => a - b);
  const sum = durations.reduce((acc, n) => acc + n, 0);
  return {
    sampleSize: durations.length,
    minDays: durations[0]!,
    medianDays: computeMedian(durations),
    meanDays: Math.round((sum / durations.length) * 10) / 10,
    maxDays: durations[durations.length - 1]!,
  };
}

/** Group submission fees paid by ISO-4217 currency code. */
export function computeFeeSummaries(state: TrackerState): readonly CurrencyFeeSummary[] {
  const buckets = new Map<
    string,
    { totalPaid: number; paidSubmissionCount: number; freeSubmissionCount: number }
  >();

  for (const sub of state.submissions) {
    const amount = sub.feePaidAmount ?? 0;
    const currency = sub.feePaidCurrency ?? 'USD';
    const current = buckets.get(currency) ?? {
      totalPaid: 0,
      paidSubmissionCount: 0,
      freeSubmissionCount: 0,
    };
    if (amount > 0) {
      current.totalPaid = Math.round((current.totalPaid + amount) * 100) / 100;
      current.paidSubmissionCount += 1;
    } else {
      current.freeSubmissionCount += 1;
    }
    buckets.set(currency, current);
  }

  return Array.from(buckets.entries())
    .map(([currency, stats]) => ({
      currency,
      totalPaid: stats.totalPaid,
      paidSubmissionCount: stats.paidSubmissionCount,
      freeSubmissionCount: stats.freeSubmissionCount,
    }))
    .sort((a, b) => b.totalPaid - a.totalPaid || a.currency.localeCompare(b.currency));
}

/** Find planned submissions whose linked catalog opportunity has an upcoming known deadline. */
export function computeUpcomingDeadlines(
  state: TrackerState,
  opportunitiesById: ReadonlyMap<string, Opportunity>,
  asOfIso: string,
  horizonDays: number = 30,
): readonly UpcomingDeadlineItem[] {
  const asOfMs = Date.parse(asOfIso);
  if (Number.isNaN(asOfMs)) return [];
  const workMap = new Map(state.works.map((w) => [w.id, w]));
  const items: UpcomingDeadlineItem[] = [];

  for (const sub of state.submissions) {
    if (sub.status !== 'planned') continue;
    const opp = opportunitiesById.get(sub.opportunityId);
    if (opp === undefined || opp.deadline.kind !== 'known') continue;

    const deadlineMs = Date.parse(opp.deadline.at);
    if (Number.isNaN(deadlineMs)) continue;

    const daysRemaining = Math.ceil((deadlineMs - asOfMs) / MS_PER_DAY);
    if (daysRemaining >= 0 && daysRemaining <= horizonDays) {
      items.push({
        submissionId: sub.id,
        workId: sub.workId,
        workTitle: workMap.get(sub.workId)?.title ?? sub.workId,
        opportunityId: sub.opportunityId,
        publisherName: sub.publisherName,
        opportunityTitle: sub.opportunityTitle,
        deadlineAt: opp.deadline.at,
        daysRemaining,
      });
    }
  }

  return items.sort((a, b) => a.daysRemaining - b.daysRemaining);
}

/** Compute complete submission analytics across the local tracker state. */
export function computeTrackerAnalytics(
  state: TrackerState,
  opportunitiesById: ReadonlyMap<string, Opportunity>,
  asOfIso: string,
): TrackerAnalytics {
  const statusCounts = Object.fromEntries(
    SUBMISSION_STATUSES.map((status) => [status, 0]),
  ) as Record<SubmissionStatus, number>;

  const genreCounts = Object.fromEntries(GENRES.map((genre) => [genre, 0])) as Record<
    Genre,
    number
  >;

  const workMap = new Map(state.works.map((w) => [w.id, w]));
  let activeCount = 0;

  for (const sub of state.submissions) {
    statusCounts[sub.status] += 1;
    if (ACTIVE_SUBMISSION_STATUSES.has(sub.status)) {
      activeCount += 1;
    }
    const work = workMap.get(sub.workId);
    if (work !== undefined) {
      genreCounts[work.genre] += 1;
    }
  }

  const decidedTotal = statusCounts.accepted + statusCounts.rejected;
  const acceptanceRatePercent =
    decidedTotal > 0 ? Math.round((statusCounts.accepted / decidedTotal) * 1000) / 10 : null;

  return {
    totalWorks: state.works.length,
    totalSubmissions: state.submissions.length,
    activeCount,
    statusCounts,
    genreCounts,
    feeSummaries: computeFeeSummaries(state),
    responseTimeStats: computeResponseTimeStats(state),
    acceptanceRatePercent,
    upcomingDeadlines: computeUpcomingDeadlines(state, opportunitiesById, asOfIso, 30),
  };
}
