/**
 * Deterministic Client-Side Submission Guideline Extractor.
 *
 * Parses pasted English publisher guideline text strictly inside the browser
 * (zero network calls, zero LLM hallucination, zero manuscript input) to
 * extract structured constraints (`wordCount`, `fee`, `simultaneousSubmissions`,
 * `previouslyPublished`, `aiPolicy`, `deadline`, `genres`) paired with the
 * exact verbatim sentence excerpts that support each extracted field.
 *
 * Any rule not explicitly evidenced in the pasted text remains `unknown` —
 * never fabricated.
 */

import type {
  AiPolicy,
  Deadline,
  Genre,
  Opportunity,
  OpportunityStatus,
  OpportunityType,
  SimultaneousSubmissionPolicy,
  SourceEvidence,
  SubmissionFee,
  TriState,
  WordCountLimit,
} from '../domain/opportunity';

export interface ExtractedGuidelineDraft {
  readonly wordCount: WordCountLimit;
  readonly fee: SubmissionFee;
  readonly simultaneousSubmissions: SimultaneousSubmissionPolicy;
  readonly previouslyPublished: TriState<boolean>;
  readonly aiPolicy: AiPolicy;
  readonly deadline: Deadline;
  readonly status: OpportunityStatus;
  readonly genres: readonly Genre[];
  readonly excerpts: Readonly<Record<string, string>>;
  readonly detectedFieldCount: number;
}

function splitSentences(text: string): readonly string[] {
  return text
    .replace(/\r\n/g, '\n')
    .split(/(?<=[.!?])\s+|\n+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

function parseNumberToken(token: string): number {
  return Number.parseInt(token.replace(/,/g, ''), 10);
}

function extractWordCount(sentences: readonly string[]): {
  readonly value: WordCountLimit;
  readonly excerpt?: string;
} {
  for (const sentence of sentences) {
    const rangeMatch =
      /\b(\d{1,2},?\d{3}|\d{3,5})\s*(?:to|–|-|—)\s*(\d{1,2},?\d{3}|\d{3,5})\s*words?\b/i.exec(
        sentence,
      );
    if (rangeMatch?.[1] !== undefined && rangeMatch[2] !== undefined) {
      const min = parseNumberToken(rangeMatch[1]);
      const max = parseNumberToken(rangeMatch[2]);
      if (Number.isFinite(min) && Number.isFinite(max) && max >= min) {
        return { value: { kind: 'known', min, max }, excerpt: sentence };
      }
    }

    const maxMatch =
      /\b(?:up to|under|maximum(?: of)?|max(?:imum)?|no more than|limit(?:ed)? to)\s+(\d{1,2},?\d{3}|\d{3,5})\s*words?\b/i.exec(
        sentence,
      );
    if (maxMatch?.[1] !== undefined) {
      const max = parseNumberToken(maxMatch[1]);
      if (Number.isFinite(max) && max > 0) {
        return { value: { kind: 'known', min: null, max }, excerpt: sentence };
      }
    }

    const minMatch =
      /\b(?:at least|minimum(?: of)?|min(?:imum)?)\s+(\d{1,2},?\d{3}|\d{3,5})\s*words?\b/i.exec(
        sentence,
      );
    if (minMatch?.[1] !== undefined) {
      const min = parseNumberToken(minMatch[1]);
      if (Number.isFinite(min) && min > 0) {
        return { value: { kind: 'known', min, max: null }, excerpt: sentence };
      }
    }
  }
  return { value: { kind: 'unknown' } };
}

function extractFee(sentences: readonly string[]): {
  readonly value: SubmissionFee;
  readonly excerpt?: string;
} {
  for (const sentence of sentences) {
    if (
      /\b(?:no\s+(?:reading|submission|entry)\s+fee|free\s+to\s+submit|submissions?\s+are\s+free|\$0\b|zero\s+fee)\b/i.test(
        sentence,
      )
    ) {
      return { value: { kind: 'known', amount: 0, currency: 'USD' }, excerpt: sentence };
    }

    const currencyMatch =
      /(?:fee|submission|reading|entry)[^.!?]{0,45}?(?:(\$|USD\s*|£|GBP\s*|€|EUR\s*)(\d+(?:\.\d{1,2})?))/i.exec(
        sentence,
      ) ??
      /(?:(\$|£|€)(\d+(?:\.\d{1,2})?))\s*(?:USD|GBP|EUR)?\s*(?:reading|submission|entry)?\s*fee\b/i.exec(
        sentence,
      );

    if (currencyMatch?.[1] !== undefined && currencyMatch[2] !== undefined) {
      const symbol = currencyMatch[1].trim().toUpperCase();
      const amount = Number.parseFloat(currencyMatch[2]);
      if (Number.isFinite(amount) && amount >= 0) {
        const currency =
          symbol.includes('£') || symbol.includes('GBP')
            ? 'GBP'
            : symbol.includes('€') || symbol.includes('EUR')
              ? 'EUR'
              : 'USD';
        return { value: { kind: 'known', amount, currency }, excerpt: sentence };
      }
    }
  }
  return { value: { kind: 'unknown' } };
}

function extractSimultaneous(sentences: readonly string[]): {
  readonly value: SimultaneousSubmissionPolicy;
  readonly excerpt?: string;
} {
  for (const sentence of sentences) {
    if (!/\bsimultaneous\b/i.test(sentence)) continue;
    if (
      /\b(?:no\s+simultaneous|do\s+not\s+accept\s+simultaneous|does\s+not\s+accept\s+simultaneous|not\s+accept\s+simultaneous|disallowed|prohibited)\b/i.test(
        sentence,
      )
    ) {
      return { value: 'disallowed', excerpt: sentence };
    }
    if (
      /\b(?:accept|welcome|allow|encourage|okay|ok|permitted)\b/i.test(sentence) &&
      /\b(?:notify|withdraw|let\s+us\s+know|inform)\b/i.test(sentence)
    ) {
      return { value: 'allowed', excerpt: sentence };
    }
    if (/\b(?:accept|welcome|allow|encourage|permitted|yes)\b/i.test(sentence)) {
      return { value: 'allowed', excerpt: sentence };
    }
    return { value: 'conditional', excerpt: sentence };
  }
  return { value: 'unknown' };
}

function extractPreviouslyPublished(sentences: readonly string[]): {
  readonly value: TriState<boolean>;
  readonly excerpt?: string;
} {
  for (const sentence of sentences) {
    if (
      /\b(?:previously\s+unpublished|must\s+be\s+unpublished|do\s+not\s+accept\s+(?:previously\s+published|reprints)|no\s+reprints|not\s+previously\s+published|original,?\s+unpublished)\b/i.test(
        sentence,
      )
    ) {
      return { value: { kind: 'known', value: false }, excerpt: sentence };
    }
    if (/\b(?:accepts?\s+reprints|reprints?\s+(?:are\s+)?(?:accepted|welcome))\b/i.test(sentence)) {
      return { value: { kind: 'known', value: true }, excerpt: sentence };
    }
  }
  return { value: { kind: 'unknown' } };
}

function extractAiPolicy(
  sentences: readonly string[],
  officialUrl: string,
): { readonly value: AiPolicy; readonly excerpt?: string } {
  for (const sentence of sentences) {
    if (
      !/\b(?:AI|artificial\s+intelligence|LLM|ChatGPT|generative\s+AI|machine[- ]generated)\b/i.test(
        sentence,
      )
    ) {
      continue;
    }
    if (
      /\b(?:no\s+AI|do\s+not\s+accept|prohibit|forbidden|not\s+accept|strictly\s+human|ban|zero\s+tolerance)\b/i.test(
        sentence,
      )
    ) {
      return {
        value: {
          status: 'disallowed',
          summary: sentence.slice(0, 180),
          ...(officialUrl !== '' ? { sourceUrl: officialUrl } : {}),
        },
        excerpt: sentence,
      };
    }
    if (/\b(?:disclose|disclosure|assisted|conditional|editing\s+only)\b/i.test(sentence)) {
      return {
        value: {
          status: 'conditional',
          summary: sentence.slice(0, 180),
          ...(officialUrl !== '' ? { sourceUrl: officialUrl } : {}),
        },
        excerpt: sentence,
      };
    }
  }
  return { value: { status: 'unknown' } };
}

const MONTH_MAP: Readonly<Record<string, number>> = {
  january: 0,
  jan: 0,
  february: 1,
  feb: 1,
  march: 2,
  mar: 2,
  april: 3,
  apr: 3,
  may: 4,
  june: 5,
  jun: 5,
  july: 6,
  jul: 6,
  august: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  october: 9,
  oct: 9,
  november: 10,
  nov: 10,
  december: 11,
  dec: 11,
};

function extractDeadlineAndStatus(sentences: readonly string[]): {
  readonly deadline: Deadline;
  readonly status: OpportunityStatus;
  readonly excerpt?: string;
} {
  let status: OpportunityStatus = 'unknown';
  let statusExcerpt: string | undefined;

  for (const sentence of sentences) {
    if (/\b(?:currently\s+closed|submissions?\s+(?:are\s+)?closed)\b/i.test(sentence)) {
      status = 'closed';
      statusExcerpt = sentence;
    } else if (
      /\b(?:currently\s+open|open\s+for\s+submissions|now\s+open|rolling\s+submissions|open\s+year[- ]round)\b/i.test(
        sentence,
      )
    ) {
      status = 'open';
      statusExcerpt = sentence;
    }

    const isoMatch = /\b(202[5-9]|203\d)-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/.exec(sentence);
    if (
      isoMatch?.[1] !== undefined &&
      isoMatch[2] !== undefined &&
      isoMatch[3] !== undefined &&
      /\b(?:deadline|closes?|until|by|before|ends?)\b/i.test(sentence)
    ) {
      return {
        deadline: {
          kind: 'known',
          at: `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}T23:59:00Z`,
          timezone: 'UTC',
        },
        status: status === 'unknown' ? 'open' : status,
        excerpt: sentence,
      };
    }

    const namedDateMatch =
      /\b(?:deadline|closes?|until|by|before|ends?)[^.!?]{0,30}?\b(January|Jan|February|Feb|March|Mar|April|Apr|May|June|Jun|July|Jul|August|Aug|September|Sep|Sept|October|Oct|November|Nov|December|Dec)\.?\s+(\d{1,2}),?\s+(202[5-9]|203\d)\b/i.exec(
        sentence,
      );
    if (
      namedDateMatch?.[1] !== undefined &&
      namedDateMatch[2] !== undefined &&
      namedDateMatch[3] !== undefined
    ) {
      const monthIndex = MONTH_MAP[namedDateMatch[1].toLowerCase()];
      const day = Number.parseInt(namedDateMatch[2], 10);
      const year = Number.parseInt(namedDateMatch[3], 10);
      if (monthIndex !== undefined && day >= 1 && day <= 31) {
        const iso = new Date(Date.UTC(year, monthIndex, day, 23, 59, 0)).toISOString();
        return {
          deadline: { kind: 'known', at: iso, timezone: 'UTC' },
          status: status === 'unknown' ? 'open' : status,
          excerpt: sentence,
        };
      }
    }
  }

  return statusExcerpt !== undefined
    ? { deadline: { kind: 'unknown' }, status, excerpt: statusExcerpt }
    : { deadline: { kind: 'unknown' }, status };
}

function extractGenres(text: string): readonly Genre[] {
  const found: Genre[] = [];
  if (/\b(?:speculative|sci[- ]?fi|science\s+fiction|fantasy|weird\s+fiction)\b/i.test(text)) {
    found.push('speculative');
  }
  if (/\b(?:flash\s+fiction|micro[- ]?fiction)\b/i.test(text)) found.push('flash');
  if (/\b(?:literary\s+fiction)\b/i.test(text)) found.push('literary');
  if (/\b(?:fiction|short\s+stor(?:y|ies))\b/i.test(text)) found.push('fiction');
  if (/\b(?:poetry|poems?)\b/i.test(text)) found.push('poetry');
  if (/\b(?:nonfiction|non-fiction|essays?|memoir)\b/i.test(text)) found.push('nonfiction');
  if (/\b(?:translation|translated)\b/i.test(text)) found.push('translation');
  return found.length > 0 ? found : ['fiction'];
}

/** Deterministically extract structured rules and verbatim excerpts from pasted guidelines text. */
export function extractGuidelinesFromText(
  rawText: string,
  officialUrl = '',
): ExtractedGuidelineDraft {
  const sentences = splitSentences(rawText);
  const wordCount = extractWordCount(sentences);
  const fee = extractFee(sentences);
  const simultaneous = extractSimultaneous(sentences);
  const previouslyPublished = extractPreviouslyPublished(sentences);
  const aiPolicy = extractAiPolicy(sentences, officialUrl);
  const deadlineInfo = extractDeadlineAndStatus(sentences);
  const genres = extractGenres(rawText);

  const excerpts: Record<string, string> = {};
  let detectedFieldCount = 0;

  if (wordCount.value.kind === 'known' && wordCount.excerpt !== undefined) {
    excerpts['wordCount'] = wordCount.excerpt;
    detectedFieldCount += 1;
  }
  if (fee.value.kind === 'known' && fee.excerpt !== undefined) {
    excerpts['fee'] = fee.excerpt;
    detectedFieldCount += 1;
  }
  if (simultaneous.value !== 'unknown' && simultaneous.excerpt !== undefined) {
    excerpts['simultaneousSubmissions'] = simultaneous.excerpt;
    detectedFieldCount += 1;
  }
  if (previouslyPublished.value.kind === 'known' && previouslyPublished.excerpt !== undefined) {
    excerpts['previouslyPublished'] = previouslyPublished.excerpt;
    detectedFieldCount += 1;
  }
  if (aiPolicy.value.status !== 'unknown' && aiPolicy.excerpt !== undefined) {
    excerpts['aiPolicy'] = aiPolicy.excerpt;
    detectedFieldCount += 1;
  }
  if (deadlineInfo.deadline.kind === 'known' && deadlineInfo.excerpt !== undefined) {
    excerpts['deadline'] = deadlineInfo.excerpt;
    detectedFieldCount += 1;
  }
  if (deadlineInfo.status !== 'unknown' && deadlineInfo.excerpt !== undefined) {
    excerpts['status'] = deadlineInfo.excerpt;
    detectedFieldCount += 1;
  }

  return {
    wordCount: wordCount.value,
    fee: fee.value,
    simultaneousSubmissions: simultaneous.value,
    previouslyPublished: previouslyPublished.value,
    aiPolicy: aiPolicy.value,
    deadline: deadlineInfo.deadline,
    status: deadlineInfo.status,
    genres,
    excerpts,
    detectedFieldCount,
  };
}

export interface CustomOpportunityBuildInput {
  readonly publisher: string;
  readonly title: string;
  readonly officialSubmissionUrl: string;
  readonly opportunityType: OpportunityType;
  readonly status: OpportunityStatus;
  readonly genres: readonly Genre[];
  readonly wordCount: WordCountLimit;
  readonly fee: SubmissionFee;
  readonly simultaneousSubmissions: SimultaneousSubmissionPolicy;
  readonly previouslyPublished: TriState<boolean>;
  readonly aiPolicy: AiPolicy;
  readonly deadline: Deadline;
  readonly rightsSummary: string;
  readonly submissionRequirementsSummary: string;
  readonly excerpts: Readonly<Record<string, string>>;
  readonly nowIso?: string;
}

/** Construct a validated `Opportunity` record from user-reviewed extracted guidelines. */
export function buildCustomOpportunity(input: CustomOpportunityBuildInput): Opportunity {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const slug = input.publisher
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 32);
  const id = `custom-${slug || 'market'}-${Date.now().toString(36)}`;

  const evidence: SourceEvidence[] = [];
  let idx = 1;
  for (const [field, excerpt] of Object.entries(input.excerpts)) {
    const trimmed = excerpt.trim();
    if (trimmed === '') continue;
    evidence.push({
      sourceId: `${id}-ev-${idx}`,
      sourceUrl: input.officialSubmissionUrl,
      sourceType: 'official_guidelines',
      retrievedAt: nowIso,
      claimFields: [field],
      verificationMethod: 'user-pasted official guidelines (deterministic local extraction)',
      excerpt: trimmed,
    });
    idx += 1;
  }

  if (evidence.length === 0) {
    evidence.push({
      sourceId: `${id}-ev-0`,
      sourceUrl: input.officialSubmissionUrl,
      sourceType: 'official_guidelines',
      retrievedAt: nowIso,
      claimFields: ['status'],
      verificationMethod: 'user-entered official guidelines URL',
      excerpt: input.submissionRequirementsSummary.slice(0, 220),
    });
  }

  return {
    id,
    publisher: input.publisher.trim(),
    title: input.title.trim(),
    opportunityType: input.opportunityType,
    status: input.status,
    genres: input.genres.length > 0 ? input.genres : ['fiction'],
    languages: ['en'],
    deadline: input.deadline,
    wordCount: input.wordCount,
    fee: input.fee,
    simultaneousSubmissions: input.simultaneousSubmissions,
    previouslyPublished: input.previouslyPublished,
    aiPolicy: input.aiPolicy,
    rightsSummary:
      input.rightsSummary.trim() ||
      'Rights terms not yet verified; review official publisher contract before accepting.',
    officialSubmissionUrl: input.officialSubmissionUrl.trim(),
    lastVerifiedAt: nowIso,
    verificationStatus: evidence.length > 1 ? 'verified' : 'needs_review',
    submissionRequirementsSummary:
      input.submissionRequirementsSummary.trim() ||
      'User-imported submission opportunity from official publisher guidelines.',
    evidence,
  };
}
