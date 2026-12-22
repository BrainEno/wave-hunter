import { describe, expect, it } from 'vitest';
import { generateLiteraryCorrespondence } from './correspondence';

describe('Offline English Literary Correspondence Builder — All 4 Templates', () => {
  it('generates a concise Cover Letter with simultaneous disclosure and bio', () => {
    const letter = generateLiteraryCorrespondence({
      kind: 'cover_letter',
      authorName: 'Lin Wei',
      authorBioEn: 'Lin Wei writes literary fiction in Taipei and New York.',
      workTitle: 'Glass Harbor',
      genre: 'fiction',
      wordCount: 3200,
      publisherName: 'Clarkesworld',
      opportunityTitle: 'Short Fiction',
      isSimultaneous: true,
    });

    expect(letter.manuscriptTextIncluded).toBe(false);
    expect(letter.subjectEn).toContain('Glass Harbor');
    expect(letter.bodyEn).toContain('3,200 words');
    expect(letter.bodyEn).toContain('simultaneous submission');
    expect(letter.bodyEn).toContain('Lin Wei writes literary fiction');
    expect(letter.annotations.length).toBeGreaterThan(0);
  });

  it('generates a polite Withdrawal Notice referencing submission date', () => {
    const letter = generateLiteraryCorrespondence({
      kind: 'withdrawal_notice',
      authorName: 'Lin Wei',
      workTitle: 'Glass Harbor',
      genre: 'fiction',
      wordCount: 3200,
      publisherName: 'Strange Horizons',
      opportunityTitle: 'Fiction Open',
      submittedDateIso: '2026-10-15',
    });

    expect(letter.manuscriptTextIncluded).toBe(false);
    expect(letter.subjectEn).toContain('Withdrawal:');
    expect(letter.bodyEn).toContain('2026-10-15');
    expect(letter.bodyEn).toContain('withdraw');
  });

  it('generates a respectful Status Query without pressuring editors', () => {
    const letter = generateLiteraryCorrespondence({
      kind: 'status_query',
      authorName: 'Lin Wei',
      workTitle: 'Salt Elegy',
      genre: 'poetry',
      wordCount: 400,
      publisherName: 'Poetry Magazine',
      opportunityTitle: 'General Poetry',
      submittedDateIso: '2026-08-01',
    });

    expect(letter.manuscriptTextIncluded).toBe(false);
    expect(letter.subjectEn).toContain('Status Query:');
    expect(letter.bodyEn).toContain('Salt Elegy');
    expect(letter.bodyEn).toContain('2026-08-01');
  });

  it('generates a Rights Clarification inquiry with custom editor questions', () => {
    const letter = generateLiteraryCorrespondence({
      kind: 'rights_clarification',
      authorName: 'Lin Wei',
      workTitle: 'Glass Harbor',
      genre: 'fiction',
      wordCount: 3200,
      publisherName: 'Harbor Press',
      opportunityTitle: 'Autumn Issue',
      rightsQuestionsEn: [
        'Does copyright revert immediately upon publication?',
        'Are audio/podcast rights non-exclusive?',
      ],
    });

    expect(letter.manuscriptTextIncluded).toBe(false);
    expect(letter.subjectEn).toContain('Rights Clarification:');
    expect(letter.bodyEn).toContain('Does copyright revert immediately upon publication?');
    expect(letter.bodyEn).toContain('Are audio/podcast rights non-exclusive?');
  });
});
