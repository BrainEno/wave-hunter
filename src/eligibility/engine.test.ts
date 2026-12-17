import { describe, expect, it } from 'vitest';
import type { Opportunity } from '../domain/opportunity';
import { validateOpportunity } from '../domain/validation';
import { evaluateEligibility } from './engine';
import type { AuthorAttributes, RuleResult } from './types';

/**
 * Build a validated opportunity with evidence claiming the given fields.
 * Verification status defaults to "verified" (fresh evidence).
 */
function makeOpportunity(overrides: Record<string, unknown> = {}): Opportunity {
  const raw: Record<string, unknown> = {
    id: 'opp-1',
    publisher: 'Test Press',
    title: 'Test Opportunity',
    opportunityType: 'magazine',
    status: 'open',
    genres: ['fiction'],
    languages: ['en'],
    deadline: { kind: 'known', at: '2026-12-31T23:59:00Z', timezone: 'UTC' },
    wordCount: { kind: 'known', min: 1000, max: 8000 },
    fee: { kind: 'known', amount: 0, currency: 'USD' },
    simultaneousSubmissions: 'allowed',
    previouslyPublished: { kind: 'known', value: false },
    aiPolicy: { status: 'allowed', sourceUrl: 'https://example.invalid/ai' },
    rightsSummary: 'First-serial rights; reverts after publication.',
    officialSubmissionUrl: 'https://example.invalid/submit',
    lastVerifiedAt: '2026-12-01T00:00:00Z',
    verificationStatus: 'verified',
    submissionRequirementsSummary: 'Fiction, 1000-8000 words.',
    evidence: [
      {
        sourceId: 'ev-1',
        sourceUrl: 'https://example.invalid/guidelines',
        sourceType: 'official_guidelines',
        retrievedAt: '2026-12-01T00:00:00Z',
        claimFields: [
          'genres',
          'languages',
          'wordCount',
          'deadline',
          'fee',
          'previouslyPublished',
          'simultaneousSubmissions',
          'aiPolicy',
          'rightsSummary',
        ],
        excerpt: 'We accept fiction of 1000-8000 words. No fee. AI use allowed.',
        verificationMethod: 'manual',
      },
    ],
    ...overrides,
  };
  const result = validateOpportunity(raw);
  if (!result.ok) {
    throw new Error(`Fixture failed validation: ${result.errors.map((e) => e.message).join('; ')}`);
  }
  return result.value;
}

const AUTHOR: AuthorAttributes = {
  genre: 'fiction',
  language: 'en',
  wordCount: 5000,
  previouslyPublished: false,
  allowsSimultaneousSubmission: true,
  maxFee: 100,
  aiPolicyConcerned: false,
};

function evaluate(
  opportunity: Opportunity,
  author: AuthorAttributes = AUTHOR,
): ReturnType<typeof evaluateEligibility> {
  return evaluateEligibility({ opportunity, author }, { now: '2026-12-10T00:00:00Z' });
}

function rule(report: { rules: readonly RuleResult[] }, ruleId: string): RuleResult {
  const found = report.rules.find((r) => r.ruleId === ruleId);
  if (found === undefined) {
    throw new Error(`Rule ${ruleId} not present in report.`);
  }
  return found;
}

describe('eligibility engine — happy path', () => {
  it('returns eligible when every applicable rule passes with fresh evidence', () => {
    const report = evaluate(makeOpportunity());
    expect(report.overall).toBe('eligible');
    expect(report.rules.every((r) => r.status === 'pass')).toBe(true);
    expect(report.rules.every((r) => r.basis === 'rule')).toBe(true);
  });

  it('every rule result carries source URL, excerpt, verified time, and freshness', () => {
    const report = evaluate(makeOpportunity());
    for (const r of report.rules) {
      expect(r.sourceUrl).toBe('https://example.invalid/guidelines');
      expect(r.excerpt).toContain('fiction');
      expect(r.verifiedAt).toBe('2026-12-01T00:00:00Z');
      expect(r.evidenceFreshness).toBe('fresh');
      expect(r.explanation.length).toBeGreaterThan(0);
    }
  });
});

describe('eligibility engine — word-count boundaries', () => {
  it('passes when word count is exactly the minimum', () => {
    const opp = makeOpportunity({ wordCount: { kind: 'known', min: 1000, max: 8000 } });
    const report = evaluate(opp, { ...AUTHOR, wordCount: 1000 });
    expect(rule(report, 'min_word_count').status).toBe('pass');
  });

  it('fails when word count is below the minimum', () => {
    const opp = makeOpportunity({ wordCount: { kind: 'known', min: 1000, max: 8000 } });
    const report = evaluate(opp, { ...AUTHOR, wordCount: 999 });
    expect(rule(report, 'min_word_count').status).toBe('fail');
    expect(report.overall).toBe('not_eligible');
  });

  it('passes when word count is exactly the maximum', () => {
    const opp = makeOpportunity({ wordCount: { kind: 'known', min: 1000, max: 8000 } });
    const report = evaluate(opp, { ...AUTHOR, wordCount: 8000 });
    expect(rule(report, 'max_word_count').status).toBe('pass');
  });

  it('fails when word count is above the maximum', () => {
    const opp = makeOpportunity({ wordCount: { kind: 'known', min: 1000, max: 8000 } });
    const report = evaluate(opp, { ...AUTHOR, wordCount: 8001 });
    expect(rule(report, 'max_word_count').status).toBe('fail');
  });

  it('returns unknown when the word-count limit is unknown', () => {
    const opp = makeOpportunity({ wordCount: { kind: 'unknown' } });
    const report = evaluate(opp);
    expect(rule(report, 'min_word_count').status).toBe('unknown');
    expect(rule(report, 'max_word_count').status).toBe('unknown');
    expect(report.overall).toBe('needs_review');
  });
});

describe('eligibility engine — evidence freshness', () => {
  it('returns unknown for stale evidence and overall needs_review', () => {
    const opp = makeOpportunity({ verificationStatus: 'stale' });
    const report = evaluate(opp);
    expect(rule(report, 'genre').status).toBe('unknown');
    expect(rule(report, 'genre').basis).toBe('conservative_assumption');
    expect(rule(report, 'genre').evidenceFreshness).toBe('stale');
    expect(report.overall).toBe('needs_review');
  });

  it('returns unknown when the relevant evidence is missing', () => {
    // Evidence that claims no fields for genre.
    const opp = makeOpportunity({
      evidence: [
        {
          sourceId: 'ev-1',
          sourceUrl: 'https://example.invalid/guidelines',
          sourceType: 'official_guidelines',
          retrievedAt: '2026-12-01T00:00:00Z',
          claimFields: ['fee'],
          excerpt: 'No fee.',
          verificationMethod: 'manual',
        },
      ],
    });
    const report = evaluate(opp);
    expect(rule(report, 'genre').status).toBe('unknown');
    expect(rule(report, 'fee_budget').status).toBe('pass');
  });

  it('returns unknown when verification status is disputed (conflicting evidence)', () => {
    const opp = makeOpportunity({ verificationStatus: 'disputed' });
    const report = evaluate(opp);
    expect(rule(report, 'genre').status).toBe('unknown');
    expect(report.overall).toBe('needs_review');
  });
});

describe('eligibility engine — genre and language', () => {
  it('fails when the author genre is not accepted', () => {
    const opp = makeOpportunity({ genres: ['poetry'] });
    const report = evaluate(opp, { ...AUTHOR, genre: 'fiction' });
    expect(rule(report, 'genre').status).toBe('fail');
    expect(report.overall).toBe('not_eligible');
  });

  it('passes when the author genre is accepted', () => {
    const opp = makeOpportunity({ genres: ['fiction', 'poetry'] });
    const report = evaluate(opp, { ...AUTHOR, genre: 'fiction' });
    expect(rule(report, 'genre').status).toBe('pass');
  });

  it('fails when the author language is not accepted', () => {
    const opp = makeOpportunity({ languages: ['fr'] });
    const report = evaluate(opp, { ...AUTHOR, language: 'en' });
    expect(rule(report, 'language').status).toBe('fail');
  });
});

describe('eligibility engine — submission window', () => {
  it('passes when the window is open and the deadline has not passed', () => {
    const opp = makeOpportunity({
      deadline: { kind: 'known', at: '2026-12-31T23:59:00Z', timezone: 'UTC' },
    });
    const report = evaluate(opp, AUTHOR);
    expect(rule(report, 'submission_window').status).toBe('pass');
  });

  it('fails when the deadline has passed', () => {
    const opp = makeOpportunity({
      deadline: { kind: 'known', at: '2026-12-01T00:00:00Z', timezone: 'UTC' },
    });
    const report = evaluate(opp);
    expect(rule(report, 'submission_window').status).toBe('fail');
    expect(report.overall).toBe('not_eligible');
  });

  it('fails when the status is closed', () => {
    const opp = makeOpportunity({ status: 'closed' });
    const report = evaluate(opp);
    expect(rule(report, 'submission_window').status).toBe('fail');
  });

  it('returns unknown when the status is unknown', () => {
    const opp = makeOpportunity({ status: 'unknown' });
    const report = evaluate(opp);
    expect(rule(report, 'submission_window').status).toBe('unknown');
  });
});

describe('eligibility engine — fee', () => {
  it('passes for a zero-fee opportunity', () => {
    const opp = makeOpportunity({ fee: { kind: 'known', amount: 0, currency: 'USD' } });
    const report = evaluate(opp);
    expect(rule(report, 'fee_budget').status).toBe('pass');
  });

  it('passes when the fee is within budget', () => {
    const opp = makeOpportunity({ fee: { kind: 'known', amount: 25, currency: 'USD' } });
    const report = evaluate(opp, { ...AUTHOR, maxFee: 50 });
    expect(rule(report, 'fee_budget').status).toBe('pass');
  });

  it('fails when the fee exceeds budget', () => {
    const opp = makeOpportunity({ fee: { kind: 'known', amount: 25, currency: 'USD' } });
    const report = evaluate(opp, { ...AUTHOR, maxFee: 10 });
    expect(rule(report, 'fee_budget').status).toBe('fail');
    expect(report.overall).toBe('not_eligible');
  });

  it('returns unknown when the fee is unknown', () => {
    const opp = makeOpportunity({ fee: { kind: 'unknown' } });
    const report = evaluate(opp);
    expect(rule(report, 'fee_budget').status).toBe('unknown');
  });
});

describe('eligibility engine — previously published', () => {
  it('passes when the author has not previously published', () => {
    const opp = makeOpportunity({ previouslyPublished: { kind: 'known', value: false } });
    const report = evaluate(opp, { ...AUTHOR, previouslyPublished: false });
    expect(rule(report, 'previously_published').status).toBe('pass');
  });

  it('passes when the opportunity accepts previously-published work', () => {
    const opp = makeOpportunity({ previouslyPublished: { kind: 'known', value: true } });
    const report = evaluate(opp, { ...AUTHOR, previouslyPublished: true });
    expect(rule(report, 'previously_published').status).toBe('pass');
  });

  it('fails when the opportunity rejects previously-published work', () => {
    const opp = makeOpportunity({ previouslyPublished: { kind: 'known', value: false } });
    const report = evaluate(opp, { ...AUTHOR, previouslyPublished: true });
    expect(rule(report, 'previously_published').status).toBe('fail');
    expect(report.overall).toBe('not_eligible');
  });

  it('returns unknown when the previously-published policy is unknown', () => {
    const opp = makeOpportunity({ previouslyPublished: { kind: 'unknown' } });
    const report = evaluate(opp, { ...AUTHOR, previouslyPublished: true });
    expect(rule(report, 'previously_published').status).toBe('unknown');
  });
});

describe('eligibility engine — simultaneous submission', () => {
  it('passes when the opportunity allows simultaneous submission', () => {
    const opp = makeOpportunity({ simultaneousSubmissions: 'allowed' });
    const report = evaluate(opp, { ...AUTHOR, allowsSimultaneousSubmission: true });
    expect(rule(report, 'simultaneous_submission').status).toBe('pass');
  });

  it('fails when the opportunity disallows simultaneous submission', () => {
    const opp = makeOpportunity({ simultaneousSubmissions: 'disallowed' });
    const report = evaluate(opp, { ...AUTHOR, allowsSimultaneousSubmission: true });
    expect(rule(report, 'simultaneous_submission').status).toBe('fail');
    expect(report.overall).toBe('not_eligible');
  });

  it('passes when the author will not submit simultaneously even if disallowed', () => {
    const opp = makeOpportunity({ simultaneousSubmissions: 'disallowed' });
    const report = evaluate(opp, { ...AUTHOR, allowsSimultaneousSubmission: false });
    expect(rule(report, 'simultaneous_submission').status).toBe('pass');
  });

  it('returns unknown for a conditional policy (conservative)', () => {
    const opp = makeOpportunity({ simultaneousSubmissions: 'conditional' });
    const report = evaluate(opp, { ...AUTHOR, allowsSimultaneousSubmission: true });
    expect(rule(report, 'simultaneous_submission').status).toBe('unknown');
  });

  it('returns unknown when the policy is unknown', () => {
    const opp = makeOpportunity({ simultaneousSubmissions: 'unknown' });
    const report = evaluate(opp, { ...AUTHOR, allowsSimultaneousSubmission: true });
    expect(rule(report, 'simultaneous_submission').status).toBe('unknown');
  });
});

describe('eligibility engine — conditional rules', () => {
  it('omits the AI-policy rule when the work does not involve AI', () => {
    const report = evaluate(makeOpportunity(), { ...AUTHOR, aiPolicyConcerned: false });
    expect(report.rules.find((r) => r.ruleId === 'ai_policy')).toBeUndefined();
  });

  it('evaluates the AI-policy rule when the work involves AI', () => {
    const opp = makeOpportunity({
      aiPolicy: { status: 'disallowed', sourceUrl: 'https://example.invalid/ai' },
    });
    const report = evaluate(opp, { ...AUTHOR, aiPolicyConcerned: true });
    const aiRule = rule(report, 'ai_policy');
    expect(aiRule.status).toBe('fail');
    expect(report.overall).toBe('not_eligible');
  });

  it('omits the rights rule when the author has no exclusivity constraint', () => {
    const report = evaluate(makeOpportunity());
    expect(report.rules.find((r) => r.ruleId === 'rights_conflict')).toBeUndefined();
  });

  it('returns unknown for the rights rule when the author has an exclusivity constraint', () => {
    const report = evaluate(makeOpportunity(), { ...AUTHOR, rightsExclusive: true });
    expect(rule(report, 'rights_conflict').status).toBe('unknown');
    expect(report.overall).toBe('needs_review');
  });
});

describe('eligibility engine — aggregation', () => {
  it('a single unknown among passes yields needs_review, not eligible', () => {
    const opp = makeOpportunity({ fee: { kind: 'unknown' } });
    const report = evaluate(opp);
    expect(report.overall).toBe('needs_review');
    expect(report.rules.some((r) => r.status === 'unknown')).toBe(true);
  });

  it('a fail dominates unknowns and yields not_eligible', () => {
    const opp = makeOpportunity({
      genres: ['poetry'],
      fee: { kind: 'unknown' },
    });
    const report = evaluate(opp, { ...AUTHOR, genre: 'fiction' });
    expect(report.overall).toBe('not_eligible');
  });
});
