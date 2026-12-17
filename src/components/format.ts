/**
 * Display helpers for opportunity fields. These normalize the domain model for
 * the UI and guarantee that unknown values are shown as unknown — never
 * fabricated, defaulted, or hidden.
 */

import type {
  AiPolicy,
  Deadline,
  OpportunityStatus,
  SubmissionFee,
  VerificationStatus,
  WordCountLimit,
} from '../domain/opportunity';

export const UNKNOWN_LABEL = 'Unknown';

export function formatDeadline(deadline: Deadline): string {
  if (deadline.kind === 'unknown') {
    return UNKNOWN_LABEL;
  }
  const date = new Date(deadline.at);
  if (Number.isNaN(date.getTime())) {
    return UNKNOWN_LABEL;
  }
  return `${date.toISOString().slice(0, 10)} (${deadline.timezone})`;
}

export function formatWordCount(wordCount: WordCountLimit): string {
  if (wordCount.kind === 'unknown') {
    return UNKNOWN_LABEL;
  }
  const min = wordCount.min === null ? 'no min' : `${wordCount.min.toLocaleString()}`;
  const max = wordCount.max === null ? 'no max' : `${wordCount.max.toLocaleString()}`;
  return `${min} – ${max} words`;
}

export function formatFee(fee: SubmissionFee): string {
  if (fee.kind === 'unknown') {
    return UNKNOWN_LABEL;
  }
  if (fee.amount === 0) {
    return 'Free';
  }
  return `${fee.currency} ${fee.amount.toFixed(2)}`;
}

export function formatAiPolicy(aiPolicy: AiPolicy): string {
  switch (aiPolicy.status) {
    case 'allowed':
      return 'Allowed';
    case 'disallowed':
      return 'Disallowed';
    case 'conditional':
      return 'Conditional';
    case 'unknown':
      return UNKNOWN_LABEL;
    default: {
      // Exhaustiveness guard; unreachable if the union stays closed.
      const exhaustive: never = aiPolicy.status;
      return exhaustive;
    }
  }
}

export function formatPreviouslyPublished(
  value: { kind: 'known'; value: boolean } | { kind: 'unknown' },
): string {
  if (value.kind === 'unknown') {
    return UNKNOWN_LABEL;
  }
  return value.value ? 'Previously published accepted' : 'Unpublished work required';
}

export function formatStatus(status: OpportunityStatus): string {
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function formatVerification(verification: VerificationStatus): string {
  switch (verification) {
    case 'verified':
      return 'Verified';
    case 'needs_review':
      return 'Needs review';
    case 'stale':
      return 'Stale';
    case 'disputed':
      return 'Disputed';
    default: {
      const exhaustive: never = verification;
      return exhaustive;
    }
  }
}

export function formatLastVerified(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return UNKNOWN_LABEL;
  }
  return date.toISOString().slice(0, 10);
}

/** A short human label for an opportunity type. */
export function formatType(type: string): string {
  const labels: Record<string, string> = {
    magazine: 'Magazine',
    publisher: 'Publisher',
    contest: 'Contest',
    anthology: 'Anthology',
    other: 'Other',
  };
  return labels[type] ?? type;
}
