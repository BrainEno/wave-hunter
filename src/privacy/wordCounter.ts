/**
 * Strictly browser-local manuscript word counter (ADR-0006, ADR-0007).
 *
 * Privacy contract:
 * - Manuscript text is processed purely in memory and never echoed in the
 *   return value.
 * - No network calls, no storage writes, no console logging, no analytics.
 * - Callers pass only the numeric `wordCount` to eligibility or scheduler checks.
 */

export interface LocalWordCountStats {
  /** Number of lexical words computed locally. */
  readonly wordCount: number;
  /** Total UTF-16 code units (standard browser length, excluding nothing). */
  readonly characterCount: number;
  /** Characters excluding all whitespace. */
  readonly characterCountNoWhitespace: number;
  /** Number of non-empty lines (useful for poetry submission limits). */
  readonly nonEmptyLineCount: number;
  /** Total lines including blank stanza separators (0 when empty). */
  readonly totalLineCount: number;
  /** Blank-line-separated paragraphs or stanzas. */
  readonly paragraphCount: number;
  /** Estimated silent reading time at 238 words/min, rounded up (0 when empty). */
  readonly estimatedReadingMinutes: number;
}

const READING_WORDS_PER_MINUTE = 238;

/**
 * Regex matching word-like tokens across Unicode letters and digits, keeping
 * internal apostrophes/hyphens within a single word (e.g. "don't", "well-worn").
 * Em-dashes (—) and en-dashes (–) split adjacent words cleanly.
 */
const WORD_TOKEN_PATTERN = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu;

/**
 * Compute deterministic local manuscript statistics without persisting,
 * logging, transmitting, or returning any substring of `text`.
 */
export function countManuscriptLocally(text: string): LocalWordCountStats {
  if (text.length === 0) {
    return {
      wordCount: 0,
      characterCount: 0,
      characterCountNoWhitespace: 0,
      nonEmptyLineCount: 0,
      totalLineCount: 0,
      paragraphCount: 0,
      estimatedReadingMinutes: 0,
    };
  }

  const normalized = text.replace(/\r\n?/g, '\n');
  const trimmed = normalized.trim();
  const characterCount = normalized.length;
  const characterCountNoWhitespace = normalized.replace(/\s+/g, '').length;

  if (trimmed.length === 0) {
    return {
      wordCount: 0,
      characterCount,
      characterCountNoWhitespace: 0,
      nonEmptyLineCount: 0,
      totalLineCount: 0,
      paragraphCount: 0,
      estimatedReadingMinutes: 0,
    };
  }

  const matches = trimmed.match(WORD_TOKEN_PATTERN);
  const wordCount = matches === null ? 0 : matches.length;

  const lines = normalized.split('\n');
  const totalLineCount = lines.length;
  const nonEmptyLineCount = lines.filter((line) => line.trim().length > 0).length;
  const paragraphCount = trimmed
    .split(/\n\s*\n+/)
    .filter((block) => block.trim().length > 0).length;

  const estimatedReadingMinutes =
    wordCount === 0 ? 0 : Math.max(1, Math.ceil(wordCount / READING_WORDS_PER_MINUTE));

  return {
    wordCount,
    characterCount,
    characterCountNoWhitespace,
    nonEmptyLineCount,
    totalLineCount,
    paragraphCount,
    estimatedReadingMinutes,
  };
}
