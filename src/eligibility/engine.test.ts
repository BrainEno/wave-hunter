import { describe, expect, it } from 'vitest';
import { evaluateEligibility } from './engine';

const AS_OF = '2026-12-01T00:00:00Z';
const rawOpportunity = (overrides: Record<string, unknown> = {}) => ({
  id: 'eligible-1',
  publisher: 'Example Review',
  title: 'Example Open Call',
  opportunityType: 'magazine',
  status: 'open',
  genres: ['fiction'],
  languages: ['en'],
  deadline: { kind: 'known', at: '2027-01-01T00:00:00Z', timezone: 'UTC' },
  wordCount: { kind: 'known', min: 100, max: 5000 },
  fee: { kind: 'known', amount: 0, currency: 'USD' },
  simultaneousSubmissions: 'allowed',
  previouslyPublished: { kind: 'known', value: true },
  aiPolicy: { status: 'allowed', sourceUrl: 'https://publisher.example/guide' },
  rightsSummary: 'Non-exclusive first publication rights.',
  officialSubmissionUrl: 'https://publisher.example/submit',
  lastVerifiedAt: AS_OF,
  verificationStatus: 'needs_review',
  submissionRequirementsSummary: 'Example rules.',
  evidence: [],
  ...overrides,
});
const author = (overrides: Record<string, unknown> = {}) => ({
  genre: 'fiction',
  language: 'en',
  wordCount: 1000,
  published: false,
  simultaneousSubmissionsAllowed: true,
  maximumFee: { amount: 5, currency: 'USD' },
  aiUse: 'none',
  rightsConstraints: [],
  ...overrides,
});
const evidence = () =>
  [
    { field: 'genres', value: ['fiction'] },
    { field: 'languages', value: ['en'] },
    { field: 'wordCount', value: { kind: 'known', min: 100, max: 5000 } },
    { field: 'status', value: 'open' },
    { field: 'deadline', value: { kind: 'known', at: '2027-01-01T00:00:00Z', timezone: 'UTC' } },
    { field: 'fee', value: { kind: 'known', amount: 0, currency: 'USD' } },
    { field: 'previouslyPublished', value: { kind: 'known', value: true } },
    { field: 'simultaneousSubmissions', value: 'allowed' },
    {
      field: 'aiPolicy',
      value: { status: 'allowed', sourceUrl: 'https://publisher.example/guide' },
    },
  ].map((item) => ({
    ...item,
    sourceUrl: 'https://publisher.example/guide',
    excerpt: `Official policy for ${item.field}.`,
    verifiedAt: AS_OF,
    sourceType: 'official_guidelines',
    verificationStatus: 'verified',
  }));
const evaluate = (options: { opportunity?: unknown; author?: unknown; evidence?: unknown } = {}) =>
  evaluateEligibility({
    opportunity: options.opportunity ?? rawOpportunity(),
    author: options.author ?? author(),
    evidence: options.evidence ?? evidence(),
    asOf: AS_OF,
    maxEvidenceAgeDays: 30,
  });

describe('deterministic eligibility engine', () => {
  it('returns all passing rules only with fresh, matching official evidence', () => {
    const result = evaluate();
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.decision).toBe('eligible');
      expect(result.value.rules.map((rule) => rule.status)).toEqual(Array(8).fill('pass'));
      expect(
        result.value.rules.every(
          (rule) =>
            rule.officialSourceUrl !== null &&
            rule.excerpt !== null &&
            rule.verificationTime === AS_OF,
        ),
      ).toBe(true);
    }
  });

  it('marks missing evidence unknown and requires manual verification', () => {
    const result = evaluate({ evidence: [] });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.decision).toBe('needs-manual-verification');
      expect(result.value.rules.every((rule) => rule.status === 'unknown')).toBe(true);
    }
  });

  it('makes a clear genre violation ineligible', () => {
    const result = evaluate({ author: author({ genre: 'poetry' }) });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.rules.find((rule) => rule.ruleId === 'genre')?.status).toBe('fail');
      expect(result.value.decision).toBe('ineligible');
    }
  });

  it('rejects conflicting official assertions as unknown', () => {
    const assertions = evidence();
    const first = assertions[0];
    const conflict = first === undefined ? [] : [...assertions, { ...first, value: ['poetry'] }];
    const result = evaluate({ evidence: conflict });
    expect(result.ok).toBe(true);
    if (result.ok)
      expect(result.value.rules.find((rule) => rule.ruleId === 'genre')?.status).toBe('unknown');
  });

  it('treats expired evidence as unknown rather than passing', () => {
    const stale = evidence().map((item) => ({ ...item, verifiedAt: '2026-10-01T00:00:00Z' }));
    const result = evaluate({ evidence: stale });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.rules.every((rule) => rule.status === 'unknown')).toBe(true);
  });

  it('checks inclusive minimum and maximum word boundaries', () => {
    const atMin = evaluate({ author: author({ wordCount: 100 }) });
    const atMax = evaluate({ author: author({ wordCount: 5000 }) });
    const below = evaluate({ author: author({ wordCount: 99 }) });
    const above = evaluate({ author: author({ wordCount: 5001 }) });
    expect(atMin.ok && atMin.value.rules.find((r) => r.ruleId === 'minimum-words')?.status).toBe(
      'pass',
    );
    expect(atMax.ok && atMax.value.rules.find((r) => r.ruleId === 'maximum-words')?.status).toBe(
      'pass',
    );
    expect(below.ok && below.value.rules.find((r) => r.ruleId === 'minimum-words')?.status).toBe(
      'fail',
    );
    expect(above.ok && above.value.rules.find((r) => r.ruleId === 'maximum-words')?.status).toBe(
      'fail',
    );
  });

  it('does not evaluate AI rules when no AI use is stated, but does when used or unknown', () => {
    const noAi = evaluate();
    const yesAi = evaluate({ author: author({ aiUse: 'used' }) });
    const unknownAi = evaluate({ author: author({ aiUse: 'unknown' }) });
    expect(noAi.ok && noAi.value.rules.some((rule) => rule.ruleId === 'ai-policy')).toBe(false);
    expect(yesAi.ok && yesAi.value.rules.find((rule) => rule.ruleId === 'ai-policy')?.status).toBe(
      'pass',
    );
    expect(
      unknownAi.ok && unknownAi.value.rules.find((rule) => rule.ruleId === 'ai-policy')?.status,
    ).toBe('unknown');
  });

  it('handles unknown publication history and rejects a clear prior-publication conflict', () => {
    const unknown = evaluate({ author: author({ published: null }) });
    const published = evaluate({
      author: author({ published: true }),
      opportunity: rawOpportunity({ previouslyPublished: { kind: 'known', value: false } }),
      evidence: evidence().map((item) =>
        item.field === 'previouslyPublished'
          ? { ...item, value: { kind: 'known', value: false } }
          : item,
      ),
    });
    expect(
      unknown.ok &&
        unknown.value.rules.find((rule) => rule.ruleId === 'previously-published')?.status,
    ).toBe('unknown');
    expect(
      published.ok &&
        published.value.rules.find((rule) => rule.ruleId === 'previously-published')?.status,
    ).toBe('fail');
  });

  it('returns unknown for a conditional simultaneous-submission policy', () => {
    const result = evaluate({
      opportunity: rawOpportunity({ simultaneousSubmissions: 'conditional' }),
      evidence: evidence().map((item) =>
        item.field === 'simultaneousSubmissions' ? { ...item, value: 'conditional' } : item,
      ),
    });
    expect(
      result.ok &&
        result.value.rules.find((rule) => rule.ruleId === 'simultaneous-submissions')?.status,
    ).toBe('unknown');
  });

  it('validates the public runtime input and rejects invalid enums and URLs', () => {
    expect(evaluate({ author: author({ genre: 'romance' }) }).ok).toBe(false);
    expect(
      evaluate({ opportunity: rawOpportunity({ officialSubmissionUrl: 'javascript:alert(1)' }) })
        .ok,
    ).toBe(false);
  });

  it('includes conditional AI and rights checks only when those constraints are supplied', () => {
    const result = evaluate({
      author: author({ aiUse: 'used', rightsConstraints: ['exclusive worldwide rights'] }),
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.rules.some((rule) => rule.ruleId === 'ai-policy')).toBe(true);
      expect(result.value.rules.find((rule) => rule.ruleId === 'rights-conflict')?.status).toBe(
        'unknown',
      );
    }
  });

  it('evaluates a normalized rights conflict only when backed by matching evidence', () => {
    const rightsEvidence = {
      field: 'rights',
      value: {
        summary: 'Non-exclusive first publication rights.',
        unavailableRights: ['exclusive worldwide rights'],
      },
      sourceUrl: 'https://publisher.example/guide',
      excerpt: 'The author grants exclusive worldwide rights.',
      verifiedAt: AS_OF,
      sourceType: 'official_guidelines',
      verificationStatus: 'verified',
    };
    const result = evaluate({
      author: author({ rightsConstraints: ['exclusive worldwide rights'] }),
      evidence: [...evidence(), rightsEvidence],
    });
    expect(
      result.ok && result.value.rules.find((rule) => rule.ruleId === 'rights-conflict')?.status,
    ).toBe('fail');
  });

  it('treats needs_review evidence as unknown and fails closed', () => {
    const needsReviewEvidence = evidence().map((item) => ({
      ...item,
      verificationStatus: 'needs_review',
    }));
    const result = evaluate({ evidence: needsReviewEvidence });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.decision).toBe('needs-manual-verification');
    expect(result.value.rules.every((rule) => rule.status === 'unknown')).toBe(true);
  });

  it('rejects string, empty, stale, or needs_review rights evidence as unknown', () => {
    const base = {
      field: 'rights',
      sourceUrl: 'https://publisher.example/guide',
      excerpt: 'First serial rights.',
      verifiedAt: AS_OF,
      sourceType: 'official_guidelines',
      verificationStatus: 'verified',
    };

    const stringVal = evaluate({
      author: author({ rightsConstraints: ['first-serial'] }),
      evidence: [...evidence(), { ...base, value: 'First serial rights.' }],
    });
    expect(
      stringVal.ok &&
        stringVal.value.rules.find((rule) => rule.ruleId === 'rights-conflict')?.status,
    ).toBe('unknown');

    const emptyRights = evaluate({
      author: author({ rightsConstraints: ['first-serial'] }),
      evidence: [
        ...evidence(),
        { ...base, value: { summary: 'First serial rights.', unavailableRights: [] } },
      ],
    });
    expect(
      emptyRights.ok &&
        emptyRights.value.rules.find((rule) => rule.ruleId === 'rights-conflict')?.status,
    ).toBe('unknown');

    const needsReviewRights = evaluate({
      author: author({ rightsConstraints: ['first-serial'] }),
      evidence: [
        ...evidence(),
        {
          ...base,
          verificationStatus: 'needs_review',
          value: { summary: 'First serial rights.', unavailableRights: ['first-serial'] },
        },
      ],
    });
    expect(
      needsReviewRights.ok &&
        needsReviewRights.value.rules.find((rule) => rule.ruleId === 'rights-conflict')?.status,
    ).toBe('unknown');

    const staleRights = evaluate({
      author: author({ rightsConstraints: ['first-serial'] }),
      evidence: [
        ...evidence(),
        {
          ...base,
          verificationStatus: 'stale',
          value: { summary: 'First serial rights.', unavailableRights: ['first-serial'] },
        },
      ],
    });
    expect(
      staleRights.ok &&
        staleRights.value.rules.find((rule) => rule.ruleId === 'rights-conflict')?.status,
    ).toBe('unknown');
  });
});
