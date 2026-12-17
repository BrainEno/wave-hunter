/**
 * Deterministic submission scheduler.
 *
 * Produces a suggested submission order from validated opportunities subject to:
 * 1. Eligibility: only opportunities whose eligibility report is "eligible" are
 *    schedulable. "not_eligible" and "needs_review" opportunities are excluded
 *    with a reason (unknown limits are handled conservatively).
 * 2. Budget: the cumulative fee of the scheduled order never exceeds the total
 *    budget.
 * 3. Simultaneous-submission policy: an opportunity that explicitly disallows
 *    simultaneous submission (or whose policy is conditional/unknown, handled
 *    conservatively) is sequenced so it never overlaps a pending submission.
 *    Because dates are not fabricated, overlap is enforced by sequencing: a
 *    no-overlap opportunity is scheduled only when the previously scheduled
 *    no-overlap opportunity has a known, evidence-backed response time (so the
 *    gap is defined). Without a known response time, the no-overlap constraint
 *    cannot be verified, so the opportunity is excluded conservatively.
 * 4. Open/close windows: only opportunities whose submission window is open are
 *    schedulable (enforced by the eligibility engine).
 * 5. Response time: never assumed without evidence; an unknown response time for
 *    a no-overlap opportunity blocks the next sequential slot.
 *
 * Algorithm: a deterministic greedy pass over opportunities sorted by deadline
 * urgency (earliest known deadline first, unknown last), then by fee ascending,
 * then by title. Complexity: O(n log n) for the sort plus O(n) for the greedy
 * pass, where n is the number of opportunities. Trade-off: the greedy pass is
 * simple and explainable but does not solve a general interval-scheduling
 * optimisation; it prioritizes deadline urgency and budget conservation, which
 * matches the submission use case.
 */

import type { Opportunity } from '../domain/opportunity';
import { evaluateEligibility } from '../eligibility/engine';
import type { EligibilityReport } from '../eligibility/types';
import type {
  ExcludedEntry,
  ExpectedResponseTime,
  ResponseTime,
  ScheduleEntry,
  ScheduleResult,
  SchedulerInput,
} from './types';

/** A no-overlap policy requires sequential handling (disallowed, or conservative). */
function requiresSequentialHandling(policy: Opportunity['simultaneousSubmissions']): boolean {
  // "allowed" permits overlap; "disallowed", "conditional", and "unknown" are
  // treated conservatively as requiring no overlap.
  return policy !== 'allowed';
}

function responseTimeOf(input: SchedulerInput, opportunityId: string): ExpectedResponseTime {
  return input.expectedResponseTimes[opportunityId] ?? { kind: 'unknown' };
}

function isKnownResponseTime(rt: ExpectedResponseTime): rt is ResponseTime {
  return 'days' in rt;
}

/** Sort key: deadline urgency, then fee, then title. Deterministic. */
function sortOpportunities(opportunities: readonly Opportunity[]): Opportunity[] {
  return [...opportunities].sort((a, b) => {
    const aDeadline =
      a.deadline.kind === 'known' ? Date.parse(a.deadline.at) : Number.POSITIVE_INFINITY;
    const bDeadline =
      b.deadline.kind === 'known' ? Date.parse(b.deadline.at) : Number.POSITIVE_INFINITY;
    if (aDeadline !== bDeadline) {
      return aDeadline - bDeadline;
    }
    if (a.fee.kind === 'known' && b.fee.kind === 'known') {
      if (a.fee.amount !== b.fee.amount) {
        return a.fee.amount - b.fee.amount;
      }
    } else if (a.fee.kind === 'known' && b.fee.kind !== 'known') {
      return -1;
    } else if (a.fee.kind !== 'known' && b.fee.kind === 'known') {
      return 1;
    }
    return a.title.localeCompare(b.title);
  });
}

/**
 * Decide whether an opportunity is schedulable from its eligibility report.
 *
 * The simultaneous-submission rule is deliberately ignored here: the scheduler
 * resolves that constraint by sequencing (see `scheduleSubmissions`), so a
 * simultaneous-rule fail or unknown must not exclude an opportunity. Every
 * other rule is enforced: a fail excludes it, and an unknown excludes it
 * conservatively (the scheduler cannot budget or schedule an unknown limit).
 */
function isSchedulable(report: EligibilityReport): { schedulable: boolean; reason?: string } {
  const blocking = report.rules.filter(
    (r) => r.ruleId !== 'simultaneous_submission' && r.status !== 'pass',
  );
  if (blocking.length === 0) {
    return { schedulable: true };
  }
  const failed = blocking.find((r) => r.status === 'fail');
  if (failed !== undefined) {
    return {
      schedulable: false,
      reason: `Not eligible: rule "${failed.ruleId}" fails (${failed.explanation}).`,
    };
  }
  const unknown = blocking[0];
  if (unknown !== undefined) {
    return {
      schedulable: false,
      reason: `Needs human review: rule "${unknown.ruleId}" is unknown (${unknown.explanation}).`,
    };
  }
  return { schedulable: false, reason: 'Not eligible.' };
}

/** Produce a deterministic, non-violating suggested submission order. */
export function scheduleSubmissions(input: SchedulerInput): ScheduleResult {
  const assumptions: string[] = [];
  const excluded: ExcludedEntry[] = [];
  const order: ScheduleEntry[] = [];

  // 1. Eligibility filter (the simultaneous rule is handled by sequencing).
  const eligible: Opportunity[] = [];
  for (const opportunity of input.opportunities) {
    const report = evaluateEligibility({ opportunity, author: input.author }, { now: input.now });
    const decision = isSchedulable(report);
    if (decision.schedulable) {
      eligible.push(opportunity);
    } else {
      excluded.push({
        opportunityId: opportunity.id,
        reason: decision.reason ?? 'Not eligible.',
      });
    }
  }

  // Record the conservative assumption applied to conditional/unknown policies.
  if (eligible.some((e) => requiresSequentialHandling(e.simultaneousSubmissions))) {
    const hasConditionalOrUnknown = eligible.some(
      (e) => e.simultaneousSubmissions === 'conditional' || e.simultaneousSubmissions === 'unknown',
    );
    if (hasConditionalOrUnknown) {
      assumptions.push(
        'Simultaneous-submission policies that are conditional or unknown are treated conservatively as disallowing overlap.',
      );
    }
  }

  // 2. Deterministic sort.
  const sorted = sortOpportunities(eligible);

  // 3. Greedy pass.
  let remainingBudget = input.budget;
  // Whether the most recently scheduled no-overlap opportunity has a known
  // response time (so the next no-overlap slot has a defined gap).
  let lastNoOverlapResponseKnown: boolean | undefined;

  for (const opportunity of sorted) {
    const fee = opportunity.fee.kind === 'known' ? opportunity.fee.amount : 0;

    // Budget constraint.
    if (fee > remainingBudget) {
      excluded.push({
        opportunityId: opportunity.id,
        reason: `Excluded: submission fee ${fee} exceeds the remaining budget of ${remainingBudget}.`,
      });
      continue;
    }

    const sequential = requiresSequentialHandling(opportunity.simultaneousSubmissions);
    if (sequential) {
      // A prior no-overlap opportunity is pending; verify a known gap exists.
      if (lastNoOverlapResponseKnown === false) {
        excluded.push({
          opportunityId: opportunity.id,
          reason:
            'Excluded: the previous no-overlap opportunity has an unknown response time, so a non-overlapping slot cannot be verified.',
        });
        continue;
      }
      // This no-overlap opportunity's own response time is needed for the
      // NEXT sequential slot. If unknown, schedule it but flag that the next
      // no-overlap slot cannot be verified.
      const rt = responseTimeOf(input, opportunity.id);
      if (!isKnownResponseTime(rt)) {
        lastNoOverlapResponseKnown = false;
        assumptions.push(
          `Opportunity "${opportunity.id}" is scheduled with an unknown response time; the next no-overlap slot cannot be verified.`,
        );
      } else {
        lastNoOverlapResponseKnown = true;
      }
    }

    order.push({
      opportunityId: opportunity.id,
      position: order.length,
      fee,
      requiresSequentialHandling: sequential,
    });
    remainingBudget -= fee;
  }

  const totalFee = order.reduce((sum, entry) => sum + entry.fee, 0);
  return { order, excluded, totalFee, assumptions };
}
