import { describe, expect, it } from 'vitest';
import {
  roundToShunnWordCount,
  runManuscriptFormatCheck,
  SHUNN_MANUSCRIPT_CHECKLIST,
} from './formatChecks';

describe('Blind-Reading Leak & Standard Manuscript Format (Shunn) Checker', () => {
  it('rounds word counts according to Shunn convention', () => {
    expect(roundToShunnWordCount(0)).toBe(0);
    expect(roundToShunnWordCount(47)).toBe(50);
    expect(roundToShunnWordCount(3142)).toBe(3100);
    expect(roundToShunnWordCount(3165)).toBe(3200);
  });

  it('detects blind-reading identity leaks (author name, email, and byline)', () => {
    const report = runManuscriptFormatCheck({
      authorName: 'Lin Wei',
      authorEmail: 'lin.wei@example.com',
      blindReadingRequired: true,
      manuscriptExcerpt:
        'Glass Harbor\nBy Lin Wei\nContact: lin.wei@example.com\n\nThe rain fell softly over the pier.',
    });

    expect(report.blindReadingSafe).toBe(false);
    expect(report.blockingCount).toBeGreaterThanOrEqual(2);
    expect(report.issues.some((i) => i.id === 'blind-leak-author-name')).toBe(true);
    expect(report.issues.some((i) => i.id === 'blind-leak-email-address')).toBe(true);
    expect(report.issues.some((i) => i.id === 'blind-leak-byline')).toBe(true);
  });

  it('passes clean anonymous text and flags Shunn typography issues', () => {
    const report = runManuscriptFormatCheck({
      authorName: 'Lin Wei',
      blindReadingRequired: true,
      manuscriptExcerpt:
        '“Hello,” she said.  He replied "goodbye" quietly.\n\n\nLater that night, the tide turned.',
    });

    expect(report.blindReadingSafe).toBe(true);
    expect(report.blockingCount).toBe(0);
    expect(report.issues.some((i) => i.id === 'shunn-double-spaces')).toBe(true);
    expect(report.issues.some((i) => i.id === 'shunn-mixed-quotes')).toBe(true);
    expect(report.issues.some((i) => i.id === 'shunn-unmarked-scene-break')).toBe(true);
    expect(SHUNN_MANUSCRIPT_CHECKLIST.length).toBeGreaterThanOrEqual(5);
  });
});
