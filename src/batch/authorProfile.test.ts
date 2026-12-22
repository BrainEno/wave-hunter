import { describe, expect, it } from 'vitest';
import {
  buildAuthorWorkAttributes,
  DEFAULT_SHARED_AUTHOR_PROFILE,
  formatAuthorProfileSummary,
  parseMaxEvidenceAgeDays,
} from './authorProfile';

describe('shared author profile helpers', () => {
  it('builds explicit AuthorWorkAttributes from shared draft state and formats all parameters', () => {
    const author = buildAuthorWorkAttributes(
      {
        ...DEFAULT_SHARED_AUTHOR_PROFILE,
        genre: 'poetry',
        language: 'en',
        published: 'true',
        simultaneous: 'false',
        maxFeeAmount: '12.5',
        maxFeeCurrency: 'gbp',
        aiUse: 'used',
        rightsInput: 'first-serial, audio-rights',
        maxEvidenceAgeDays: '45',
      },
      1200,
    );

    expect(author).toEqual({
      genre: 'poetry',
      language: 'en',
      wordCount: 1200,
      published: true,
      simultaneousSubmissionsAllowed: false,
      maximumFee: { amount: 12.5, currency: 'GBP' },
      aiUse: 'used',
      rightsConstraints: ['first-serial', 'audio-rights'],
    });

    const age = parseMaxEvidenceAgeDays('45');
    expect(age).toBe(45);

    const summary = formatAuthorProfileSummary(author, age);
    expect(summary.find((row) => row.label === 'Genre')?.value).toBe('poetry');
    expect(summary.find((row) => row.label === 'Max fee budget')?.value).toBe('GBP 12.50');
    expect(summary.find((row) => row.label === 'Max evidence age')?.value).toBe('45 days');
    expect(summary.find((row) => row.label === 'Rights constraints')?.value).toBe(
      'first-serial, audio-rights',
    );
  });
});
