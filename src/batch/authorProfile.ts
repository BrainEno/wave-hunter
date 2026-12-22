/**
 * Shared writer-profile state for Batch Eligibility Screener and Side-by-Side
 * Opportunity Comparator so both views evaluate opportunities against the exact
 * same explicit, user-visible author metadata (zero hidden defaults).
 */

import type { Genre } from '../domain/opportunity';
import type { AuthorWorkAttributes } from '../eligibility/engine';

export type TriBoolString = 'unknown' | 'true' | 'false';

export interface SharedAuthorProfileDraft {
  readonly genre: Genre;
  readonly language: string;
  readonly published: TriBoolString;
  readonly simultaneous: TriBoolString;
  readonly maxFeeAmount: string;
  readonly maxFeeCurrency: string;
  readonly aiUse: 'none' | 'used' | 'unknown';
  readonly rightsInput: string;
  readonly maxEvidenceAgeDays: string;
}

export const DEFAULT_SHARED_AUTHOR_PROFILE: SharedAuthorProfileDraft = {
  genre: 'fiction',
  language: 'en',
  published: 'false',
  simultaneous: 'true',
  maxFeeAmount: '5',
  maxFeeCurrency: 'USD',
  aiUse: 'none',
  rightsInput: '',
  maxEvidenceAgeDays: '90',
};

export function parseTriBoolString(value: TriBoolString): boolean | null {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return null;
}

export function parseMaxEvidenceAgeDays(raw: string, fallback = 90): number {
  const parsed = Number.parseInt(raw, 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
}

export function buildAuthorWorkAttributes(
  draft: SharedAuthorProfileDraft,
  wordCount: number | null,
): AuthorWorkAttributes {
  const parsedFee = Number.parseFloat(draft.maxFeeAmount);
  const feeBudget =
    Number.isFinite(parsedFee) &&
    parsedFee >= 0 &&
    /^[A-Za-z]{3}$/.test(draft.maxFeeCurrency.trim())
      ? { amount: parsedFee, currency: draft.maxFeeCurrency.trim().toUpperCase() }
      : null;

  const rights = draft.rightsInput
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return {
    genre: draft.genre,
    language: draft.language.trim() || 'en',
    wordCount,
    published: parseTriBoolString(draft.published),
    simultaneousSubmissionsAllowed: parseTriBoolString(draft.simultaneous),
    maximumFee: feeBudget,
    aiUse: draft.aiUse,
    rightsConstraints: rights,
  };
}

export function formatAuthorProfileSummary(
  author: AuthorWorkAttributes,
  maxEvidenceAgeDays: number,
): readonly { readonly label: string; readonly value: string }[] {
  const publishedLabel =
    author.published === null ? 'Unknown' : author.published ? 'Yes' : 'No (unpublished)';
  const simultaneousLabel =
    author.simultaneousSubmissionsAllowed === null
      ? 'Unknown'
      : author.simultaneousSubmissionsAllowed
        ? 'Yes'
        : 'No';
  const feeLabel =
    author.maximumFee === null
      ? 'None / unknown'
      : `${author.maximumFee.currency} ${author.maximumFee.amount.toFixed(2)}`;
  const rightsLabel =
    author.rightsConstraints.length === 0 ? 'None declared' : author.rightsConstraints.join(', ');

  return [
    { label: 'Genre', value: author.genre },
    { label: 'Language', value: author.language },
    {
      label: 'Word count',
      value: author.wordCount === null ? 'Unknown' : `${author.wordCount.toLocaleString()} words`,
    },
    { label: 'Previously published', value: publishedLabel },
    { label: 'Simultaneous submissions', value: simultaneousLabel },
    { label: 'Max fee budget', value: feeLabel },
    { label: 'AI use', value: author.aiUse },
    { label: 'Rights constraints', value: rightsLabel },
    { label: 'Max evidence age', value: `${maxEvidenceAgeDays} days` },
  ];
}
