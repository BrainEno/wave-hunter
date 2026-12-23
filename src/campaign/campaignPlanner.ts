/**
 * Deterministic Multi-Wave Submission Campaign Planner.
 *
 * Strict integrity invariants:
 *   - Fee & Budget Integrity: Distinguishes confirmed free ($0), confirmed USD
 *     paid, confirmed non-USD paid (never summed into USD), and unknown fees
 *     (never treated as $0 or auto-scheduled into USD-budgeted Wave 1).
 *   - Simultaneous Conflict Integrity: Respects work-level simultaneous
 *     preference, active Tracker submissions, active exclusive publishers,
 *     target exclusive rules, and unknown/conditional policies.
 *   - Full 4-State AI Disclosure: Preserves none / editing_only /
 *     assisted_drafting / unspecified without lossy boolean coercion.
 *   - Strict Input & Timezone Validation: Compares UTC instants via Date.parse
 *     and never silently substitutes plausible defaults for invalid user input.
 */

import type { Genre, Opportunity } from '../domain/opportunity';
import {
  ACTIVE_SUBMISSION_STATUSES,
  type TrackerState,
  type WorkAiDisclosure,
} from '../tracker/types';
import type { CampaignCandidateSource } from './sourceMerge';

export interface CampaignWorkProfile {
  readonly workId?: string;
  readonly title: string;
  readonly genre: Genre;
  readonly wordCount: number;
  readonly simultaneousAllowed: boolean;
  readonly previouslyPublished: boolean;
  readonly aiDisclosure: WorkAiDisclosure;
  readonly authorName: string;
  readonly authorBio: string;
}

export interface CampaignPlannerInput {
  readonly work: CampaignWorkProfile;
  readonly opportunities: readonly Opportunity[];
  readonly sourceById?: ReadonlyMap<string, CampaignCandidateSource>;
  readonly trackerState: TrackerState;
  readonly asOfIso: string;
  readonly budgetUsd: number;
  readonly maxWave1Size: number;
}

/** Explicit discriminated fee classification — never coerces unknown or non-USD into $0 USD. */
export type CampaignFeeAssessment =
  | { readonly kind: 'free'; readonly usdAmount: 0 }
  | {
      readonly kind: 'paid_usd';
      readonly amount: number;
      readonly currency: 'USD';
      readonly usdAmount: number;
    }
  | { readonly kind: 'paid_non_usd'; readonly amount: number; readonly currency: string }
  | { readonly kind: 'unknown' };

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
  readonly source?: CampaignCandidateSource;
  readonly wave: 1 | 2 | 3;
  readonly feeAssessment: CampaignFeeAssessment;
  readonly score: FitScoreBreakdown;
  readonly requiresExclusiveHandling: boolean;
  readonly warnings: readonly string[];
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

export type CampaignBlockReasonCode =
  'work_exclusive_with_active_tracker' | 'active_exclusive_submission_in_tracker';

export interface CampaignBlockStatus {
  readonly code: CampaignBlockReasonCode;
  readonly detail: string;
  readonly blockingPublishers: readonly string[];
}

export interface SubmissionCampaignPlan {
  readonly inputErrors: readonly string[];
  readonly totalScreened: number;
  readonly eligibleCount: number;
  readonly excludedCount: number;
  readonly wave1: readonly CampaignTarget[];
  readonly wave2: readonly CampaignTarget[];
  readonly wave3: readonly CampaignTarget[];
  readonly excluded: readonly ExcludedOpportunity[];
  readonly wave1ConfirmedUsdFee: number;
  readonly remainingUsdBudget: number;
  readonly unverifiedFeeCount: number;
  readonly activeTrackerCountForWork: number;
  readonly wave1Block: CampaignBlockStatus | null;
}

export function assessOpportunityFee(opportunity: Opportunity): CampaignFeeAssessment {
  const fee = opportunity.fee;
  if (fee.kind === 'unknown') {
    return { kind: 'unknown' };
  }
  if (!Number.isFinite(fee.amount) || fee.amount < 0) {
    return { kind: 'unknown' };
  }
  if (fee.amount === 0) {
    return { kind: 'free', usdAmount: 0 };
  }
  const currency = fee.currency.trim().toUpperCase();
  if (currency === 'USD') {
    return {
      kind: 'paid_usd',
      amount: fee.amount,
      currency: 'USD',
      usdAmount: fee.amount,
    };
  }
  return {
    kind: 'paid_non_usd',
    amount: fee.amount,
    currency: currency || 'UNKNOWN',
  };
}

export function formatCampaignFeeLabel(assessment: CampaignFeeAssessment): string {
  switch (assessment.kind) {
    case 'free':
      return 'Free ($0)';
    case 'paid_usd':
      return `$${assessment.amount} USD`;
    case 'paid_non_usd':
      return `${assessment.amount} ${assessment.currency} (non-USD)`;
    case 'unknown':
      return 'Unknown fee (verify)';
  }
}

function evaluateDeadline(
  opportunity: Opportunity,
  asOfMs: number,
): { readonly passed: boolean; readonly unparseable: boolean; readonly display: string } {
  if (opportunity.deadline.kind !== 'known') {
    return { passed: false, unparseable: false, display: '' };
  }
  const deadlineMs = Date.parse(opportunity.deadline.at);
  if (Number.isNaN(deadlineMs)) {
    return { passed: false, unparseable: true, display: opportunity.deadline.at };
  }
  return {
    passed: deadlineMs < asOfMs,
    unparseable: false,
    display: `${opportunity.deadline.at} (${opportunity.deadline.timezone})`,
  };
}

function scoreOpportunity(
  opportunity: Opportunity,
  work: CampaignWorkProfile,
  feeAssessment: CampaignFeeAssessment,
): FitScoreBreakdown {
  const genreScore = opportunity.genres.includes(work.genre) ? 35 : 10;

  let wordCountScore = 10;
  if (opportunity.wordCount.kind === 'known') {
    const min = opportunity.wordCount.min ?? 0;
    const max = opportunity.wordCount.max ?? Number.POSITIVE_INFINITY;
    if (work.wordCount >= min && work.wordCount <= max) {
      wordCountScore = 20;
    }
  }

  let feeScore = 6;
  if (feeAssessment.kind === 'free') {
    feeScore = 20;
  } else if (feeAssessment.kind === 'paid_usd') {
    if (feeAssessment.amount <= 3) feeScore = 16;
    else if (feeAssessment.amount <= 10) feeScore = 12;
    else feeScore = 6;
  } else if (feeAssessment.kind === 'paid_non_usd') {
    feeScore = 8;
  } else {
    feeScore = 4;
  }

  const simultaneousScore =
    opportunity.simultaneousSubmissions === 'allowed'
      ? 15
      : opportunity.simultaneousSubmissions === 'conditional'
        ? 8
        : opportunity.simultaneousSubmissions === 'unknown'
          ? 6
          : 4;

  const evidenceScore =
    opportunity.evidence.length === 0 ? 0 : Math.min(10, opportunity.evidence.length * 3 + 1);

  return {
    total: genreScore + wordCountScore + feeScore + simultaneousScore + evidenceScore,
    genreScore,
    wordCountScore,
    feeScore,
    simultaneousScore,
    evidenceScore,
  };
}

function validatePlannerInputs(input: CampaignPlannerInput): string[] {
  const errors: string[] = [];
  if (!Number.isInteger(input.work.wordCount) || input.work.wordCount <= 0) {
    errors.push('Word count must be a positive whole number.');
  }
  if (!Number.isFinite(input.budgetUsd) || input.budgetUsd < 0) {
    errors.push('Wave 1 USD budget must be a non-negative number.');
  }
  if (!Number.isInteger(input.maxWave1Size) || input.maxWave1Size < 1 || input.maxWave1Size > 10) {
    errors.push('Max Wave 1 slots must be a whole number between 1 and 10.');
  }
  if (Number.isNaN(Date.parse(input.asOfIso))) {
    errors.push('Reference timestamp (asOfIso) must be a valid ISO-8601 date/time.');
  }
  return errors;
}

/**
 * Build a deterministic, conflict-aware 3-Wave Submission Campaign Plan.
 */
export function buildSubmissionCampaign(input: CampaignPlannerInput): SubmissionCampaignPlan {
  const inputErrors = validatePlannerInputs(input);
  if (inputErrors.length > 0) {
    return {
      inputErrors,
      totalScreened: 0,
      eligibleCount: 0,
      excludedCount: 0,
      wave1: [],
      wave2: [],
      wave3: [],
      excluded: [],
      wave1ConfirmedUsdFee: 0,
      remainingUsdBudget: 0,
      unverifiedFeeCount: 0,
      activeTrackerCountForWork: 0,
      wave1Block: null,
    };
  }

  const { work, trackerState, asOfIso, budgetUsd, maxWave1Size } = input;
  const asOfMs = Date.parse(asOfIso);

  // Deduplicate incoming opportunities defensively by ID
  const uniqueOpportunities: Opportunity[] = [];
  const seenOppIds = new Set<string>();
  const oppById = new Map<string, Opportunity>();
  for (const opp of input.opportunities) {
    if (seenOppIds.has(opp.id)) continue;
    seenOppIds.add(opp.id);
    uniqueOpportunities.push(opp);
    oppById.set(opp.id, opp);
  }

  // Active submissions for this specific work (if linked to Tracker)
  const activeSubsForWork =
    work.workId !== undefined
      ? trackerState.submissions.filter(
          (sub) => sub.workId === work.workId && ACTIVE_SUBMISSION_STATUSES.has(sub.status),
        )
      : [];
  const activeOpportunityIds = new Set(activeSubsForWork.map((s) => s.opportunityId));

  // Detect if any active Tracker submission is at an exclusive publisher
  const activeExclusivePublishers: string[] = [];
  for (const sub of activeSubsForWork) {
    const matchedOpp = oppById.get(sub.opportunityId);
    if (matchedOpp?.simultaneousSubmissions === 'disallowed') {
      activeExclusivePublishers.push(matchedOpp.publisher);
    }
  }

  // Determine whether Wave 1 immediate dispatch is blocked by active Tracker state
  let wave1Block: CampaignBlockStatus | null = null;
  if (activeExclusivePublishers.length > 0) {
    wave1Block = {
      code: 'active_exclusive_submission_in_tracker',
      detail: `Wave 1 is blocked because this work already has an active exclusive submission at ${activeExclusivePublishers.join(', ')}. Wait for a decision or withdraw before submitting elsewhere.`,
      blockingPublishers: activeExclusivePublishers,
    };
  } else if (activeSubsForWork.length > 0 && !work.simultaneousAllowed) {
    const activeNames = Array.from(new Set(activeSubsForWork.map((s) => s.publisherName)));
    wave1Block = {
      code: 'work_exclusive_with_active_tracker',
      detail: `Wave 1 is blocked because simultaneous submissions are disabled for this work and it is already active at ${activeNames.join(', ')}.`,
      blockingPublishers: activeNames,
    };
  }

  const excluded: ExcludedOpportunity[] = [];
  const eligible: Array<{
    readonly opportunity: Opportunity;
    readonly source?: CampaignCandidateSource;
    readonly feeAssessment: CampaignFeeAssessment;
    readonly score: FitScoreBreakdown;
    readonly requiresExclusiveHandling: boolean;
    readonly warnings: readonly string[];
  }> = [];

  for (const opportunity of uniqueOpportunities) {
    if (opportunity.status === 'closed') {
      excluded.push({
        opportunity,
        reasonCode: 'closed',
        detail: 'Currently closed to submissions.',
      });
      continue;
    }

    const deadlineCheck = evaluateDeadline(opportunity, asOfMs);
    if (deadlineCheck.passed) {
      excluded.push({
        opportunity,
        reasonCode: 'deadline_passed',
        detail: `Deadline (${deadlineCheck.display}) has passed as of ${asOfIso}.`,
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

    if (
      (work.aiDisclosure === 'assisted_drafting' || work.aiDisclosure === 'editing_only') &&
      opportunity.aiPolicy.status === 'disallowed'
    ) {
      excluded.push({
        opportunity,
        reasonCode: 'ai_policy_conflict',
        detail:
          work.aiDisclosure === 'editing_only'
            ? 'Publisher disallows AI-assisted submissions; verify whether editing-only assistance is permitted.'
            : 'Publisher prohibits AI-assisted drafting.',
      });
      continue;
    }

    const feeAssessment = assessOpportunityFee(opportunity);
    const score = scoreOpportunity(opportunity, work, feeAssessment);
    const requiresExclusiveHandling =
      opportunity.simultaneousSubmissions === 'disallowed' || !work.simultaneousAllowed;

    const warnings: string[] = [];
    if (feeAssessment.kind === 'unknown') {
      warnings.push('Fee is unknown — verify on official guidelines before submitting.');
    } else if (feeAssessment.kind === 'paid_non_usd') {
      warnings.push(
        `Fee is denominated in ${feeAssessment.currency} (${feeAssessment.amount} ${feeAssessment.currency}) — not summed into USD budget.`,
      );
    }
    if (opportunity.simultaneousSubmissions === 'unknown') {
      warnings.push(
        'Simultaneous-submission policy is unknown — verify before submitting alongside other markets.',
      );
    } else if (opportunity.simultaneousSubmissions === 'conditional') {
      warnings.push(
        'Simultaneous submissions are conditional — review publisher conditions before dispatching.',
      );
    }
    if (
      work.aiDisclosure === 'unspecified' &&
      (opportunity.aiPolicy.status === 'disallowed' ||
        opportunity.aiPolicy.status === 'conditional')
    ) {
      warnings.push(
        'Work AI disclosure is unspecified while publisher restricts AI — confirm AI status before sending.',
      );
    }
    if (deadlineCheck.unparseable) {
      warnings.push(`Deadline timestamp "${deadlineCheck.display}" could not be parsed — verify.`);
    }
    if (opportunity.evidence.length === 0) {
      warnings.push('No verbatim guideline evidence recorded — verify rules on official page.');
    }
    const candidateSource = input.sourceById?.get(opportunity.id);
    if (candidateSource === 'synthetic_demo') {
      warnings.push(
        'Fictional Demo Fixture — Schema-validated synthetic data only; NOT real-world publisher guidelines.',
      );
    }
    if (candidateSource === 'live_oaw_peer_attested') {
      warnings.push(
        'Peer-attested remote OAW node — NOT independently verified by WaveHunter. Manually verify publisher identity and official submission endpoint before submitting.',
      );
    }

    eligible.push({
      opportunity,
      ...(candidateSource !== undefined ? { source: candidateSource } : {}),
      feeAssessment,
      score,
      requiresExclusiveHandling,
      warnings,
    });
  }

  // Deterministic ranking: highest score -> confirmed USD/free first -> lowest known fee -> publisher name
  eligible.sort((a, b) => {
    if (b.score.total !== a.score.total) return b.score.total - a.score.total;
    const aKnownUsd = a.feeAssessment.kind === 'free' || a.feeAssessment.kind === 'paid_usd';
    const bKnownUsd = b.feeAssessment.kind === 'free' || b.feeAssessment.kind === 'paid_usd';
    if (aKnownUsd !== bKnownUsd) return aKnownUsd ? -1 : 1;
    const aAmt =
      a.feeAssessment.kind === 'free'
        ? 0
        : a.feeAssessment.kind === 'paid_usd'
          ? a.feeAssessment.usdAmount
          : Number.POSITIVE_INFINITY;
    const bAmt =
      b.feeAssessment.kind === 'free'
        ? 0
        : b.feeAssessment.kind === 'paid_usd'
          ? b.feeAssessment.usdAmount
          : Number.POSITIVE_INFINITY;
    if (aAmt !== bAmt) return aAmt - bAmt;
    return a.opportunity.publisher.localeCompare(b.opportunity.publisher);
  });

  const wave1: CampaignTarget[] = [];
  const wave2: CampaignTarget[] = [];
  const wave3: CampaignTarget[] = [];

  let spentUsd = 0;
  let wave1HasExclusive = false;
  let unverifiedFeeCount = 0;

  for (const candidate of eligible) {
    const hasUnverifiedFee =
      candidate.feeAssessment.kind === 'unknown' || candidate.feeAssessment.kind === 'paid_non_usd';
    if (hasUnverifiedFee) {
      unverifiedFeeCount += 1;
    }

    const usdFee =
      candidate.feeAssessment.kind === 'free'
        ? 0
        : candidate.feeAssessment.kind === 'paid_usd'
          ? candidate.feeAssessment.usdAmount
          : null;

    const fitsUsdBudget = usdFee !== null && spentUsd + usdFee <= budgetUsd + 1e-9;

    // Unknown or conditional simultaneous-submission policies must NEVER enter
    // immediate Wave 1 dispatch regardless of candidate ranking or whether
    // Wave 1 is currently empty.
    const simPolicy = candidate.opportunity.simultaneousSubmissions;
    const hasUnverifiedSimultaneousPolicy = simPolicy === 'unknown' || simPolicy === 'conditional';
    const wave1HasUnverifiedSimultaneous = wave1.some(
      (existing) =>
        existing.opportunity.simultaneousSubmissions === 'unknown' ||
        existing.opportunity.simultaneousSubmissions === 'conditional',
    );

    const canJoinWave1 =
      wave1Block === null &&
      wave1.length < maxWave1Size &&
      fitsUsdBudget &&
      !hasUnverifiedFee &&
      !hasUnverifiedSimultaneousPolicy &&
      !wave1HasUnverifiedSimultaneous &&
      !wave1HasExclusive &&
      (!candidate.requiresExclusiveHandling || wave1.length === 0);

    const buildHoldReason = (fallback: string): string => {
      if (wave1Block !== null) {
        return 'Held from Wave 1 due to active Tracker exclusivity constraint';
      }
      if (candidate.feeAssessment.kind === 'unknown') {
        return 'Held from Wave 1 — unknown fee requires manual verification';
      }
      if (candidate.feeAssessment.kind === 'paid_non_usd') {
        return `Held from Wave 1 — non-USD fee (${candidate.feeAssessment.amount} ${candidate.feeAssessment.currency}) cannot be verified against USD budget`;
      }
      if (simPolicy === 'unknown') {
        return 'Held from Wave 1 — simultaneous-submission policy is unknown and requires manual verification';
      }
      if (simPolicy === 'conditional') {
        return 'Held from Wave 1 — simultaneous-submission policy is conditional and requires manual review';
      }
      if (!fitsUsdBudget) {
        return 'Held from Wave 1 (exceeds Wave 1 USD budget)';
      }
      if (candidate.requiresExclusiveHandling) {
        return 'Held from Wave 1 (requires exclusive submission window)';
      }
      if (wave1HasExclusive) {
        return 'Held from Wave 1 (Wave 1 is occupied by an exclusive primary target)';
      }
      return fallback;
    };

    if (canJoinWave1 && usdFee !== null) {
      spentUsd += usdFee;
      if (candidate.requiresExclusiveHandling) {
        wave1HasExclusive = true;
      }
      wave1.push({
        opportunity: candidate.opportunity,
        ...(candidate.source !== undefined ? { source: candidate.source } : {}),
        wave: 1,
        feeAssessment: candidate.feeAssessment,
        score: candidate.score,
        requiresExclusiveHandling: candidate.requiresExclusiveHandling,
        warnings: candidate.warnings,
        waveReason: candidate.requiresExclusiveHandling
          ? 'Exclusive primary slot (solo Wave 1)'
          : 'Confirmed within USD budget & simultaneous policy',
      });
    } else if (wave2.length < maxWave1Size) {
      wave2.push({
        opportunity: candidate.opportunity,
        ...(candidate.source !== undefined ? { source: candidate.source } : {}),
        wave: 2,
        feeAssessment: candidate.feeAssessment,
        score: candidate.score,
        requiresExclusiveHandling: candidate.requiresExclusiveHandling,
        warnings: candidate.warnings,
        waveReason: buildHoldReason('Queued for Wave 2 replacement on first Wave 1 decision'),
      });
    } else {
      wave3.push({
        opportunity: candidate.opportunity,
        ...(candidate.source !== undefined ? { source: candidate.source } : {}),
        wave: 3,
        feeAssessment: candidate.feeAssessment,
        score: candidate.score,
        requiresExclusiveHandling: candidate.requiresExclusiveHandling,
        warnings: candidate.warnings,
        waveReason: buildHoldReason('Reserve queue for subsequent cycle'),
      });
    }
  }

  return {
    inputErrors: [],
    totalScreened: uniqueOpportunities.length,
    eligibleCount: eligible.length,
    excludedCount: excluded.length,
    wave1,
    wave2,
    wave3,
    excluded,
    wave1ConfirmedUsdFee: Math.round(spentUsd * 100) / 100,
    remainingUsdBudget: Math.max(0, Math.round((budgetUsd - spentUsd) * 100) / 100),
    unverifiedFeeCount,
    activeTrackerCountForWork: activeSubsForWork.length,
    wave1Block,
  };
}
