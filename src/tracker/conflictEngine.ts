/**
 * Deterministic Simultaneous-Submission Conflict, Withdrawal Obligation,
 * Rights Exclusivity, and Overdue Query Engine.
 *
 * Cross-checks the user's browser-local submission log against official
 * opportunity rules from the catalog. Unknown policies are NEVER assumed
 * permissive — they yield explicit conservative warnings.
 */

import type { Opportunity } from '../domain/opportunity';
import {
  ACTIVE_SUBMISSION_STATUSES,
  type CandidateSubmissionCheck,
  type OverdueQueryAlert,
  type SubmissionRecord,
  type TrackedWork,
  type TrackerConflict,
  type TrackerState,
  type WithdrawalObligation,
} from './types';

const MS_PER_DAY = 86_400_000;
const DEFAULT_OVERDUE_QUERY_DAYS = 90;

function daysBetween(fromIso: string, toIso: string): number | null {
  const fromMs = Date.parse(fromIso);
  const toMs = Date.parse(toIso);
  if (Number.isNaN(fromMs) || Number.isNaN(toMs)) return null;
  return Math.floor((toMs - fromMs) / MS_PER_DAY);
}

/**
 * Evaluate whether submitting `workId` to `candidate` would violate
 * simultaneous-submission rules, duplicate an active submission, or collide
 * with a prior acceptance / active rights exclusivity window.
 */
export function checkCandidateSubmissionSafety(
  state: TrackerState,
  workId: string,
  candidate: Opportunity,
  opportunitiesById: ReadonlyMap<string, Opportunity>,
  asOfIso: string,
): CandidateSubmissionCheck {
  const work = state.works.find((w) => w.id === workId);
  const workTitle = work?.title ?? workId;
  const workSubs = state.submissions.filter((s) => s.workId === workId);
  const activeSubs = workSubs.filter((s) => ACTIVE_SUBMISSION_STATUSES.has(s.status));
  const acceptedSubs = workSubs.filter((s) => s.status === 'accepted');

  const conflicts: TrackerConflict[] = [];

  // 1. Duplicate active submission to the exact same opportunity
  const duplicateActive = activeSubs.find((s) => s.opportunityId === candidate.id);
  if (duplicateActive !== undefined) {
    conflicts.push({
      id: `dup-${workId}-${candidate.id}`,
      kind: 'duplicate_active_submission',
      severity: 'blocking',
      workId,
      workTitle,
      targetOpportunityId: candidate.id,
      relatedSubmissionIds: [duplicateActive.id],
      messageEn: `"${workTitle}" already has an active (${duplicateActive.status}) submission at ${candidate.publisher}.`,
      messageZh: `《${workTitle}》在 ${candidate.publisher} 已有进行中（${duplicateActive.status}）的投稿记录。`,
      actionEn: 'Wait for a decision or withdraw the active record before re-submitting.',
      actionZh: '请等待审稿结果或撤回原投稿后再重新提交。',
    });
  }

  // 2. Simultaneous submission checks when other active submissions exist
  const otherActiveSubs = activeSubs.filter((s) => s.opportunityId !== candidate.id);
  if (otherActiveSubs.length > 0) {
    const activePublishers = otherActiveSubs.map((s) => s.publisherName).join(', ');
    if (candidate.simultaneousSubmissions === 'disallowed') {
      conflicts.push({
        id: `sim-target-${workId}-${candidate.id}`,
        kind: 'simultaneous_prohibited_by_target',
        severity: 'blocking',
        workId,
        workTitle,
        targetOpportunityId: candidate.id,
        relatedSubmissionIds: otherActiveSubs.map((s) => s.id),
        messageEn: `${candidate.publisher} prohibits simultaneous submissions, but "${workTitle}" is currently active at: ${activePublishers}.`,
        messageZh: `${candidate.publisher} 明确禁止一稿多投，但《${workTitle}》目前仍在以下刊物审稿中：${activePublishers}。`,
        actionEn: `Wait for decisions from ${activePublishers} or withdraw before submitting to ${candidate.publisher}.`,
        actionZh: `请先等待上述刊物结果或完成撤稿，再向 ${candidate.publisher} 投稿。`,
      });
    } else if (candidate.simultaneousSubmissions === 'unknown') {
      conflicts.push({
        id: `sim-unknown-${workId}-${candidate.id}`,
        kind: 'simultaneous_policy_unknown',
        severity: 'warning',
        workId,
        workTitle,
        targetOpportunityId: candidate.id,
        relatedSubmissionIds: otherActiveSubs.map((s) => s.id),
        messageEn: `${candidate.publisher}'s simultaneous-submission policy is unknown/unverified while "${workTitle}" is active at: ${activePublishers}.`,
        messageZh: `${candidate.publisher} 的一稿多投政策未知/未核验，而《${workTitle}》目前仍在 ${activePublishers} 审稿中。`,
        actionEn: 'Verify the official guidelines directly before submitting simultaneously.',
        actionZh: '请先核对官方最新指南，确认允许一稿多投后再提交。',
      });
    }

    // Check whether any ALREADY active market prohibits simultaneous submissions
    for (const activeSub of otherActiveSubs) {
      const activeOpp = opportunitiesById.get(activeSub.opportunityId);
      if (activeOpp !== undefined && activeOpp.simultaneousSubmissions === 'disallowed') {
        conflicts.push({
          id: `sim-active-${workId}-${activeSub.id}-${candidate.id}`,
          kind: 'simultaneous_prohibited_by_active_market',
          severity: 'blocking',
          workId,
          workTitle,
          targetOpportunityId: candidate.id,
          relatedSubmissionIds: [activeSub.id],
          messageEn: `Active market ${activeSub.publisherName} prohibits simultaneous submissions for "${workTitle}", blocking new submissions to ${candidate.publisher}.`,
          messageZh: `正在审稿的 ${activeSub.publisherName} 禁止一稿多投，因此当前不可将《${workTitle}》再投往 ${candidate.publisher}。`,
          actionEn: `Wait for ${activeSub.publisherName} to respond or withdraw from ${activeSub.publisherName} first.`,
          actionZh: `请等待 ${activeSub.publisherName} 回复或先向其撤稿。`,
        });
      }
    }
  }

  // 3. Prior acceptance & reprint / rights exclusivity collisions
  if (acceptedSubs.length > 0 || work?.previouslyPublished === true) {
    if (
      candidate.previouslyPublished.kind === 'known' &&
      candidate.previouslyPublished.value === false
    ) {
      conflicts.push({
        id: `reprint-${workId}-${candidate.id}`,
        kind: 'reprint_disallowed_after_acceptance',
        severity: 'blocking',
        workId,
        workTitle,
        targetOpportunityId: candidate.id,
        relatedSubmissionIds: acceptedSubs.map((s) => s.id),
        messageEn: `${candidate.publisher} does not accept previously published work/reprints, and "${workTitle}" is already accepted or previously published.`,
        messageZh: `${candidate.publisher} 不接受已发表/转载作品，而《${workTitle}》已有录用或已发表记录。`,
        actionEn:
          'Target reprint-friendly markets instead, or verify anthology reprint eligibility.',
        actionZh: '请改投接受转载（Reprints）的刊物或选集。',
      });
    }

    for (const acc of acceptedSubs) {
      if (acc.rightsExclusivityUntil !== undefined) {
        const daysLeft = daysBetween(asOfIso, acc.rightsExclusivityUntil);
        if (daysLeft !== null && daysLeft >= 0) {
          conflicts.push({
            id: `excl-${workId}-${acc.id}-${candidate.id}`,
            kind: 'rights_exclusivity_window_active',
            severity: 'blocking',
            workId,
            workTitle,
            targetOpportunityId: candidate.id,
            relatedSubmissionIds: [acc.id],
            messageEn: `"${workTitle}" is under an active rights exclusivity window with ${acc.publisherName} until ${acc.rightsExclusivityUntil} (${daysLeft} days remaining).`,
            messageZh: `《${workTitle}》正处于 ${acc.publisherName} 的版权独占期内（截止 ${acc.rightsExclusivityUntil}，剩余 ${daysLeft} 天）。`,
            actionEn: `Do not submit reprints or translations until rights revert after ${acc.rightsExclusivityUntil}.`,
            actionZh: `请在 ${acc.rightsExclusivityUntil} 版权回归后再投递转载或译作。`,
          });
        }
      }
    }
  }

  const hasBlocking = conflicts.some((c) => c.severity === 'blocking');
  return {
    workId,
    opportunityId: candidate.id,
    canSubmitSafely: !hasBlocking,
    conflicts,
  };
}

/**
 * Detect all active withdrawal obligations: works that have been accepted at one
 * publisher while still having active submissions pending at other publishers.
 */
export function computeWithdrawalObligations(state: TrackerState): readonly WithdrawalObligation[] {
  const workMap = new Map<string, TrackedWork>(state.works.map((w) => [w.id, w]));
  const obligations: WithdrawalObligation[] = [];

  for (const work of state.works) {
    const subs = state.submissions.filter((s) => s.workId === work.id);
    const accepted = subs.find((s) => s.status === 'accepted');
    if (accepted === undefined) continue;

    const pendingOthers = subs.filter(
      (s) => s.id !== accepted.id && ACTIVE_SUBMISSION_STATUSES.has(s.status),
    );
    if (pendingOthers.length === 0) continue;

    obligations.push({
      workId: work.id,
      workTitle: workMap.get(work.id)?.title ?? work.id,
      acceptedSubmissionId: accepted.id,
      acceptedPublisher: accepted.publisherName,
      ...(accepted.decidedAt !== undefined ? { acceptedAt: accepted.decidedAt } : {}),
      pendingSubmissionsToWithdraw: pendingOthers.map((s) => ({
        submissionId: s.id,
        opportunityId: s.opportunityId,
        publisherName: s.publisherName,
        opportunityTitle: s.opportunityTitle,
        ...(s.submittedAt !== undefined ? { submittedAt: s.submittedAt } : {}),
        ...(s.officialUrl !== undefined ? { officialUrl: s.officialUrl } : {}),
      })),
    });
  }

  return obligations;
}

/**
 * Detect active submissions that have exceeded their expected response window
 * (making them eligible for a polite editorial status query).
 */
export function computeOverdueQueryAlerts(
  state: TrackerState,
  asOfIso: string,
  defaultThresholdDays: number = DEFAULT_OVERDUE_QUERY_DAYS,
): readonly OverdueQueryAlert[] {
  const workMap = new Map<string, TrackedWork>(state.works.map((w) => [w.id, w]));
  const alerts: OverdueQueryAlert[] = [];

  for (const sub of state.submissions) {
    if (!ACTIVE_SUBMISSION_STATUSES.has(sub.status) || sub.submittedAt === undefined) {
      continue;
    }
    const elapsed = daysBetween(sub.submittedAt, asOfIso);
    if (elapsed === null || elapsed < 0) continue;

    const threshold = sub.expectedResponseDays ?? defaultThresholdDays;
    if (elapsed > threshold) {
      alerts.push({
        submissionId: sub.id,
        workId: sub.workId,
        workTitle: workMap.get(sub.workId)?.title ?? sub.workId,
        publisherName: sub.publisherName,
        opportunityTitle: sub.opportunityTitle,
        submittedAt: sub.submittedAt,
        daysElapsed: elapsed,
        expectedResponseDays: threshold,
        overdueByDays: elapsed - threshold,
        ...(sub.officialUrl !== undefined ? { officialUrl: sub.officialUrl } : {}),
      });
    }
  }

  return alerts.sort((a, b) => b.overdueByDays - a.overdueByDays);
}

/**
 * Audit the entire local tracker state for live conflicts across all works:
 * - Withdrawal obligations after acceptance
 * - Active simultaneous-submission violations among currently open submissions
 * - Overdue response alerts
 */
export function auditAllTrackerConflicts(
  state: TrackerState,
  opportunitiesById: ReadonlyMap<string, Opportunity>,
  asOfIso: string,
): readonly TrackerConflict[] {
  const conflicts: TrackerConflict[] = [];

  // 1. Withdrawal obligations
  const withdrawals = computeWithdrawalObligations(state);
  for (const ob of withdrawals) {
    const pubs = ob.pendingSubmissionsToWithdraw.map((p) => p.publisherName).join(', ');
    conflicts.push({
      id: `withdraw-${ob.workId}-${ob.acceptedSubmissionId}`,
      kind: 'withdrawal_required_after_acceptance',
      severity: 'blocking',
      workId: ob.workId,
      workTitle: ob.workTitle,
      relatedSubmissionIds: [
        ob.acceptedSubmissionId,
        ...ob.pendingSubmissionsToWithdraw.map((p) => p.submissionId),
      ],
      messageEn: `"${ob.workTitle}" was accepted by ${ob.acceptedPublisher}, but still has ${ob.pendingSubmissionsToWithdraw.length} active submission(s) at: ${pubs}.`,
      messageZh: `《${ob.workTitle}》已被 ${ob.acceptedPublisher} 录用，但仍有 ${ob.pendingSubmissionsToWithdraw.length} 份进行中的投稿尚未撤回：${pubs}。`,
      actionEn:
        'Send polite withdrawal notices to each pending publisher immediately and mark them Withdrawn.',
      actionZh: '请立即向上述刊物发送礼貌撤稿信，并将记录状态更新为“已撤回”。',
    });
  }

  // 2. Simultaneous violations among active submissions of the same work
  const activeByWork = new Map<string, SubmissionRecord[]>();
  for (const sub of state.submissions) {
    if (!ACTIVE_SUBMISSION_STATUSES.has(sub.status)) continue;
    const list = activeByWork.get(sub.workId) ?? [];
    list.push(sub);
    activeByWork.set(sub.workId, list);
  }

  const workMap = new Map(state.works.map((w) => [w.id, w]));
  for (const [workId, activeSubs] of activeByWork.entries()) {
    if (activeSubs.length < 2) continue;
    const workTitle = workMap.get(workId)?.title ?? workId;
    for (const sub of activeSubs) {
      const opp = opportunitiesById.get(sub.opportunityId);
      if (opp !== undefined && opp.simultaneousSubmissions === 'disallowed') {
        const peers = activeSubs
          .filter((other) => other.id !== sub.id)
          .map((other) => other.publisherName)
          .join(', ');
        conflicts.push({
          id: `live-sim-${workId}-${sub.id}`,
          kind: 'simultaneous_prohibited_by_active_market',
          severity: 'blocking',
          workId,
          workTitle,
          targetOpportunityId: sub.opportunityId,
          relatedSubmissionIds: activeSubs.map((s) => s.id),
          messageEn: `Simultaneous violation: ${sub.publisherName} prohibits simultaneous submissions, yet "${workTitle}" is also active at: ${peers}.`,
          messageZh: `一稿多投冲突：${sub.publisherName} 禁止一稿多投，但《${workTitle}》同时还在 ${peers} 审稿中。`,
          actionEn: `Withdraw "${workTitle}" from ${sub.publisherName} or from the conflicting markets to stay compliant.`,
          actionZh: `请尽快从 ${sub.publisherName} 或其他冲突刊物撤回《${workTitle}》以保持合规。`,
        });
      }
    }
  }

  // 3. Overdue response alerts
  const overdue = computeOverdueQueryAlerts(state, asOfIso);
  for (const alert of overdue) {
    conflicts.push({
      id: `overdue-${alert.submissionId}`,
      kind: 'overdue_response_query_eligible',
      severity: 'info',
      workId: alert.workId,
      workTitle: alert.workTitle,
      relatedSubmissionIds: [alert.submissionId],
      messageEn: `"${alert.workTitle}" at ${alert.publisherName} has been pending for ${alert.daysElapsed} days (expected ${alert.expectedResponseDays} days).`,
      messageZh: `《${alert.workTitle}》在 ${alert.publisherName} 已等待 ${alert.daysElapsed} 天（超过预期 ${alert.expectedResponseDays} 天）。`,
      actionEn:
        'Check the publisher FAQ for query policy and consider sending a brief, polite status query.',
      actionZh: '请查阅该刊 FAQ 确认催稿规则，可考虑发送礼貌的审稿进度询问信。',
    });
  }

  return conflicts;
}
