import { describe, expect, it } from 'vitest';
import { countManuscriptLocally } from './wordCounter';

describe('local manuscript word counter', () => {
  it('returns zeroes for empty and whitespace-only strings', () => {
    expect(countManuscriptLocally('')).toEqual({
      wordCount: 0,
      characterCount: 0,
      characterCountNoWhitespace: 0,
      nonEmptyLineCount: 0,
      totalLineCount: 0,
      paragraphCount: 0,
      estimatedReadingMinutes: 0,
    });
    const ws = countManuscriptLocally('   \n\t\r\n  ');
    expect(ws.wordCount).toBe(0);
    expect(ws.characterCountNoWhitespace).toBe(0);
    expect(ws.nonEmptyLineCount).toBe(0);
    expect(ws.totalLineCount).toBe(0);
    expect(ws.paragraphCount).toBe(0);
    expect(ws.estimatedReadingMinutes).toBe(0);
  });

  it('counts simple prose words, characters, and reading time', () => {
    const stats = countManuscriptLocally('The harbor held still at dawn.');
    expect(stats.wordCount).toBe(6);
    expect(stats.characterCount).toBe(30);
    expect(stats.characterCountNoWhitespace).toBe(25);
    expect(stats.nonEmptyLineCount).toBe(1);
    expect(stats.totalLineCount).toBe(1);
    expect(stats.paragraphCount).toBe(1);
    expect(stats.estimatedReadingMinutes).toBe(1);
  });

  it('keeps contractions and hyphenated compounds as single words', () => {
    const stats = countManuscriptLocally("Don't forget the well-worn coat—it’s cold outside.");
    // Tokens: Don't | forget | the | well-worn | coat | it’s | cold | outside
    expect(stats.wordCount).toBe(8);
  });

  it('counts poetry stanzas and lines accurately across CRLF and LF', () => {
    const poem = 'Line one\r\nLine two\r\n\r\nStanza two\nFinal line';
    const stats = countManuscriptLocally(poem);
    expect(stats.wordCount).toBe(8);
    expect(stats.nonEmptyLineCount).toBe(4);
    expect(stats.totalLineCount).toBe(5);
    expect(stats.paragraphCount).toBe(2);
  });

  it('supports Unicode accented letters and numerals', () => {
    const stats = countManuscriptLocally('Café noir in 2026: naïve résumé.');
    expect(stats.wordCount).toBe(6);
  });

  it('ignores standalone punctuation marks', () => {
    const stats = countManuscriptLocally('Hello ... — -- !!! world?');
    expect(stats.wordCount).toBe(2);
  });

  it('computes reading time rounding up at 238 wpm', () => {
    const words = Array.from({ length: 477 }, () => 'word').join(' ');
    const stats = countManuscriptLocally(words);
    expect(stats.wordCount).toBe(477);
    expect(stats.estimatedReadingMinutes).toBe(3);
  });

  it('never leaks manuscript text in its returned object', () => {
    const sentinel = 'SECRET-MANUSCRIPT-SENTINEL-987654';
    const stats = countManuscriptLocally(`Opening line ${sentinel} closing line.`);
    expect(stats.wordCount).toBe(5);
    expect(JSON.stringify(stats)).not.toContain(sentinel);
    expect(Object.keys(stats).sort()).toEqual([
      'characterCount',
      'characterCountNoWhitespace',
      'estimatedReadingMinutes',
      'nonEmptyLineCount',
      'paragraphCount',
      'totalLineCount',
      'wordCount',
    ]);
  });
});
