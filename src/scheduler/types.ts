/**
 * Type contracts for the deterministic submission scheduler.
 *
 * The scheduler produces a suggested submission order from validated
 * opportunities, the author's attributes, simultaneous-submission policies,
 * open/close windows, fees, a total budget, and evidence-backed expected
 * response times. It is pure TypeScript and deterministic: the same input
 * always yields the same order. No acceptance probability and no fabricated
 * dates are used.
 */

import type { Opportunity } from '../domain/opportunity';
import type { AuthorAttributes } from '../eligibility/types';

/** An evidence-backed expected response period. */
export interface ResponseTime {
  readonly days: number;
}

/** Either a known response period or an explicit unknown. */
export type ExpectedResponseTime = ResponseTime | { readonly kind: 'unknown' };

/** Input to the scheduler. */
export interface SchedulerInput {
  readonly opportunities: readonly Opportunity[];
  readonly author: AuthorAttributes;
  /** Total submission-fee budget the author is willing to spend. */
  readonly budget: number;
  /** ISO 8601 instant used as "now". */
  readonly now: string;
  /**
   * Evidence-backed expected response time per opportunity id. An id absent
   * from this map is treated as unknown (the scheduler never assumes a response
   * time without evidence).
   */
  readonly expectedResponseTimes: Readonly<Record<string, ExpectedResponseTime>>;
}

/** An opportunity placed in the suggested submission order. */
export interface ScheduleEntry {
  readonly opportunityId: string;
  readonly position: number;
  readonly fee: number;
  /** Whether this entry requires sequential (no-overlap) handling. */
  readonly requiresSequentialHandling: boolean;
}

/** An opportunity that could not be scheduled, with the reason. */
export interface ExcludedEntry {
  readonly opportunityId: string;
  readonly reason: string;
}

/** Output of the scheduler. */
export interface ScheduleResult {
  readonly order: readonly ScheduleEntry[];
  readonly excluded: readonly ExcludedEntry[];
  /** Total fee committed by the suggested order. */
  readonly totalFee: number;
  /** Assumptions applied for unknown/conditional policies. */
  readonly assumptions: readonly string[];
}
