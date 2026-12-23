import { describe, expect, it } from 'vitest';
import { validateOpportunity } from '../domain/validation';
import { buildCustomOpportunity, extractGuidelinesFromText } from './guidelineExtractor';

describe('Deterministic Client-Side Submission Guideline Extractor', () => {
  it('extracts word count, fee, simultaneous, previously published, AI policy, and deadline with verbatim excerpts', () => {
    const text = [
      'Submissions are currently open until March 31, 2027.',
      'We accept speculative short stories from 1,500 to 6,000 words.',
      'Reading fee is $3 per submission.',
      'Simultaneous submissions are welcome; please notify us immediately if accepted elsewhere.',
      'All work must be previously unpublished.',
      'We do not accept AI-generated or LLM-written work.',
    ].join(' ');

    const draft = extractGuidelinesFromText(text, 'https://example-journal.org/submit');

    expect(draft.status).toBe('open');
    expect(draft.deadline).toEqual({
      kind: 'known',
      at: '2027-03-31T23:59:00.000Z',
      timezone: 'UTC',
    });
    expect(draft.wordCount).toEqual({ kind: 'known', min: 1500, max: 6000 });
    expect(draft.fee).toEqual({ kind: 'known', amount: 3, currency: 'USD' });
    expect(draft.simultaneousSubmissions).toBe('allowed');
    expect(draft.previouslyPublished).toEqual({ kind: 'known', value: false });
    expect(draft.aiPolicy.status).toBe('disallowed');
    expect(draft.genres).toContain('speculative');
    expect(draft.detectedFieldCount).toBeGreaterThanOrEqual(6);
    expect(draft.excerpts['wordCount']).toContain('1,500 to 6,000 words');
    expect(draft.excerpts['aiPolicy']).toContain('AI-generated');
  });

  it('keeps unstated fields strictly unknown rather than fabricating defaults', () => {
    const draft = extractGuidelinesFromText('Send us your best literary essays.');
    expect(draft.wordCount).toEqual({ kind: 'unknown' });
    expect(draft.fee).toEqual({ kind: 'unknown' });
    expect(draft.simultaneousSubmissions).toBe('unknown');
    expect(draft.previouslyPublished).toEqual({ kind: 'unknown' });
    expect(draft.aiPolicy.status).toBe('unknown');
    expect(draft.deadline).toEqual({ kind: 'unknown' });
    expect(draft.genres).toContain('nonfiction');
  });

  it('builds a schema-valid Opportunity from extracted guidelines', () => {
    const text = 'No reading fee. Up to 4,000 words of fiction. No simultaneous submissions.';
    const draft = extractGuidelinesFromText(text, 'https://northstar.example/guidelines');
    const opp = buildCustomOpportunity({
      publisher: 'North Star Review',
      title: 'North Star — Fiction',
      officialSubmissionUrl: 'https://northstar.example/guidelines',
      opportunityType: 'magazine',
      status: 'open',
      genres: draft.genres,
      wordCount: draft.wordCount,
      fee: draft.fee,
      simultaneousSubmissions: draft.simultaneousSubmissions,
      previouslyPublished: draft.previouslyPublished,
      aiPolicy: draft.aiPolicy,
      deadline: draft.deadline,
      rightsSummary: 'First North American Serial Rights.',
      submissionRequirementsSummary: text,
      excerpts: draft.excerpts,
      nowIso: '2026-12-23T06:00:00.000Z',
    });

    const validation = validateOpportunity(opp);
    expect(validation.ok).toBe(true);
    expect(opp.fee).toEqual({ kind: 'known', amount: 0, currency: 'USD' });
    expect(opp.simultaneousSubmissions).toBe('disallowed');
    expect(opp.evidence.length).toBeGreaterThanOrEqual(3);
  });
});
