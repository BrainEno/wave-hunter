/**
 * Deterministic Multi-Wave Submission Campaign Planner.
 *
 * Transforms a writer's non-manuscript work metadata + budget + active
 * SubmissionTracker state into a conflict-aware 3-Wave Submission Strategy:
 *   - Wave 1 (Primary Batch): immediate simultaneous submissions within budget
 *   - Wave 2 (Replacement Queue): next-best targets ready on any Wave 1 rejection
 *   - Wave 3 (Reserve / Overflow): remaining eligible targets
 *   - Excluded: ineligible or conflicting markets with explicit reason codes
 *
 * Pure, deterministic, 100% client-side, zero manuscript text ever accepted.
 */

import type { Genre, Opportunity } from '../domain/opportunity';
import { ACTIVE_SUBMISSION_STATUSES, type TrackerState } from '../tracker/types';

export interface CampaignWorkProfile {
  readonly workId?: string;
  readonly title: string;
  readonly genre: Genre;
  readonly wordCount: number;
  readonly simultaneousAllowed: boolean;
  readonly previouslyPublished: boolean;
  readonly aiAssisted: boolean;
  readonly authorName: string;
  readonly authorBio: string;
}

export interface CampaignPlannerInput {
  readonly work: CampaignWorkProfile;
  readonly opportunities: readonly Opportunity[];
  readonly trackerState: TrackerState;
  readonly asOfIso: string;
  readonly budgetUsd: number;
  readonly maxWave1Size: number;
}

export interface FitScoreBreakdown {
  readonly total: number;
  readonly genreScore: number;
  readonly wordCountScore: number;
  readonly feeScore: number;
  readonly simultaneousScore: number;
  readonly evidenceScore: number;
}

export interface CampaignTarget {
  readonly opportunity: Opportunity;
  readonly wave: 1 | 2 | 3;
  readonly estimatedFeeUsd: number;
  readonly score: FitScoreBreakdown;
  readonly requiresExclusiveHandling: boolean;
  readonly waveReason: string;
}

export type ExclusionReasonCode =
  | 'closed'
  | 'deadline_passed'
  | 'word_count_out_of_range'
  | 'previously_published_disallowed'
  | 'ai_policy_conflict'
  | 'already_active_in_tracker'
  | 'exclusive_conflict_with_active_tracker';

export interface ExcludedOpportunity {
  readonly opportunity: Opportunity;
  readonly reasonCode: ExclusionReasonCode;
  readonly detail: string;
}

export interface SubmissionCampaignPlan {
  readonly totalScreened: number;
  readonly eligibleCount: number;
  readonly excludedCount: number;
  readonly wave1: readonly CampaignTarget[];
  readonly wave2: readonly CampaignTarget[];
  readonly wave3: readonly CampaignTarget[];
  readonly excluded: readonly ExcludedOpportunity[];
  readonly wave1EstimatedFeeUsd: number;
  readonly remainingBudgetUsd: number;
  readonly activeTrackerCountForWork: number;
}

function estimateFeeUsd(opportunity: Opportunity): number {
  const fee = opportunity.fee;
  if (fee.kind === 'known') {
    return fee.amount;
  }
  return 0;
}

function isDeadlinePassed(opportunity: Opportunity, asOfIso: string): boolean {
  if (opportunity.deadline.kind !== 'known') return false;
  const asOfDate = asOfIso.slice(0, 10);
  return opportunity.deadline.at.slice(0, 10) < asOfDate;
}

function scoreOpportunity(opportunity: Opportunity, work: CampaignWorkProfile): FitScoreBreakdown {
  const genreScore = opportunity.genres.includes(work.genre) ? 35 : 10;

  let wordCountScore = 12;
  if (opportunity.wordCount.kind === 'known') {
    const min = opportunity.wordCount.min ?? 0;
    const max = opportunity.wordCount.max ?? Number.POSITIVE_INFINITY;
    if (work.wordCount >= min && work.wordCount <= max) {
      wordCountScore = 20;
    }
  }

  let feeScore = 10;
  if (opportunity.fee.kind === 'known') {
    if (opportunity.fee.amount === 0) feeScore = 20;
    else if (opportunity.fee.amount <= 3) feeScore = 16;
    else if (opportunity.fee.amount <= 10) feeScore = 12;
    else feeScore = 6;
  }

  const simultaneousScore =
    opportunity.simultaneousSubmissions === 'allowed'
      ? 15
      : opportunity.simultaneousSubmissions === 'unknown'
        ? 8
        : 4;

  const evidenceScore = Math.min(10, opportunity.evidence.length * 3 + 1);

  return {
    total: genreScore + wordCountScore + feeScore + simultaneousScore + evidenceScore,
    genreScore,
    wordCountScore,
    feeScore,
    simultaneousScore,
    evidenceScore,
  };
}

/**
 * Build a deterministic, conflict-aware 3-Wave Submission Campaign Plan.
 */
export function buildSubmissionCampaign(input: CampaignPlannerInput): SubmissionCampaignPlan {
  const { work, opportunities, trackerState, asOfIso } = input;
  const safeBudget = Number.isFinite(input.budgetUsd) && input.budgetUsd >= 0 ? input.budgetUsd : 0;
  const safeMaxWave1 = Math.max(1, Math.min(10, Math.floor(input.maxWave1Size || 3)));

  const activeSubsForWork =
    work.workId !== undefined
      ? trackerState.submissions.filter(
          (sub) => sub.workId === work.workId && ACTIVE_SUBMISSION_STATUSES.has(sub.status),
        )
      : [];
  const activeOpportunityIds = new Set(activeSubsForWork.map((s) => s.opportunityId));

  const excluded: ExcludedOpportunity[] = [];
  const eligible: Array<{
    readonly opportunity: Opportunity;
    readonly estimatedFeeUsd: number;
    readonly score: FitScoreBreakdown;
    readonly requiresExclusiveHandling: boolean;
  }> = [];

  for (const opportunity of opportunities) {
    if (opportunity.status === 'closed') {
      excluded.push({
        opportunity,
        reasonCode: 'closed',
        detail: 'Currently closed to submissions.',
      });
      continue;
    }

    if (isDeadlinePassed(opportunity, asOfIso)) {
      excluded.push({
        opportunity,
        reasonCode: 'deadline_passed',
        detail: `Deadline (${opportunity.deadline.kind === 'known' ? opportunity.deadline.at.slice(0, 10) : ''}) has passed as of ${asOfIso.slice(0, 10)}.`,
      });
      continue;
    }

    if (activeOpportunityIds.has(opportunity.id)) {
      excluded.push({
        opportunity,
        reasonCode: 'already_active_in_tracker',
        detail: 'This work is already actively under review at this publisher.',
      });
      continue;
    }

    if (opportunity.simultaneousSubmissions === 'disallowed' && activeSubsForWork.length > 0) {
      excluded.push({
        opportunity,
        reasonCode: 'exclusive_conflict_with_active_tracker',
        detail:
          'Publisher disallows simultaneous submissions, and this work already has an active submission in Tracker.',
      });
      continue;
    }

    if (opportunity.wordCount.kind === 'known') {
      const min = opportunity.wordCount.min;
      const max = opportunity.wordCount.max;
      if ((min !== null && work.wordCount < min) || (max !== null && work.wordCount > max)) {
        excluded.push({
          opportunity,
          reasonCode: 'word_count_out_of_range',
          detail: `Work word count (${work.wordCount}) falls outside publisher range (${min ?? 0}–${max ?? '∞'}).`,
        });
        continue;
      }
    }

    if (
      work.previouslyPublished &&
      opportunity.previouslyPublished.kind === 'known' &&
      !opportunity.previouslyPublished.value
    ) {
      excluded.push({
        opportunity,
        reasonCode: 'previously_published_disallowed',
        detail: 'Publisher requires unpublished work.',
      });
      continue;
    }

    if (work.aiAssisted && opportunity.aiPolicy.status === 'disallowed') {
      excluded.push({
        opportunity,
        reasonCode: 'ai_policy_conflict',
        detail: 'Publisher strictly prohibits AI-assisted work.',
      });
      continue;
    }

    const score = scoreOpportunity(opportunity, work);
    const estimatedFeeUsd = estimateFeeUsd(opportunity);
    const requiresExclusiveHandling =
      opportunity.simultaneousSubmissions === 'disallowed' || !work.simultaneousAllowed;

    eligible.push({
      opportunity,
      estimatedFeeUsd,
      score,
      requiresExclusiveHandling,
    });
  }

  eligible.sort((a, b) => {
    if (b.score.total !== a.score.total) return b.score.total - a.score.total;
    if (a.estimatedFeeUsd !== b.estimatedFeeUsd) return a.estimatedFeeUsd - b.estimatedFeeUsd;
    return a.opportunity.publisher.localeCompare(b.opportunity.publisher);
  });

  const wave1: CampaignTarget[] = [];
  const wave2: CampaignTarget[] = [];
  const wave3: CampaignTarget[] = [];

  let spentUsd = 0;
  let wave1HasExclusive = false;

  for (const candidate of eligible) {
    const fitsBudget = spentUsd + candidate.estimatedFeeUsd <= safeBudget + 1e-9;
    const canJoinWave1 =
      wave1.length < safeMaxWave1 &&
      fitsBudget &&
      !wave1HasExclusive &&
      (!candidate.requiresExclusiveHandling || wave1.length === 0);

    if (canJoinWave1) {
      spentUsd += candidate.estimatedFeeUsd;
      if (candidate.requiresExclusiveHandling) {
        wave1HasExclusive = true;
      }
      wave1.push({
        opportunity: candidate.opportunity,
        wave: 1,
        estimatedFeeUsd: candidate.estimatedFeeUsd,
        score: candidate.score,
        requiresExclusiveHandling: candidate.requiresExclusiveHandling,
        waveReason: candidate.requiresExclusiveHandling
          ? 'Exclusive primary slot (solo Wave 1)'
          : 'Top fit within budget & simultaneous cap',
      });
    } else if (wave2.length < safeMaxWave1) {
      wave2.push({
        opportunity: candidate.opportunity,
        wave: 2,
        estimatedFeeUsd: candidate.estimatedFeeUsd,
        score: candidate.score,
        requiresExclusiveHandling: candidate.requiresExclusiveHandling,
        waveReason: !fitsBudget
          ? 'Queued for Wave 2 (exceeds Wave 1 budget)'
          : candidate.requiresExclusiveHandling
            ? 'Queued for Wave 2 (requires exclusive window)'
            : 'Immediate replacement on first Wave 1 rejection',
      });
    } else {
      wave3.push({
        opportunity: candidate.opportunity,
        wave: 3,
        estimatedFeeUsd: candidate.estimatedFeeUsd,
        score: candidate.score,
        requiresExclusiveHandling: candidate.requiresExclusiveHandling,
        waveReason: 'Reserve queue for subsequent cycle',
      });
    }
  }

  return {
    totalScreened: opportunities.length,
    eligibleCount: eligible.length,
    excludedCount: excluded.length,
    wave1,
    wave2,
    wave3,
    excluded,
    wave1EstimatedFeeUsd: Math.round(spentUsd * 100) / 100,
    remainingBudgetUsd: Math.max(0, Math.round((safeBudget - spentUsd) * 100) / 100),
    activeTrackerCountForWork: activeSubsForWork.length,
  };
}
