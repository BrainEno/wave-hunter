/**
 * Actionable Submission Packet Builder.
 *
 * Generates a copy- and download-ready Markdown Submission Packet for any
 * campaign target:
 *   - Comprehensive blind-review / double-blind / anonymous-review detection
 *     (never claims automated compliance — explicitly lists remaining manual
 *     anonymization steps).
 *   - Accurate 4-state AI disclosure language (`none`, `editing_only`,
 *     `assisted_drafting`, `unspecified`) — never fabricates human-only claims.
 *   - Distinguishes confirmed free, confirmed USD paid, confirmed non-USD paid,
 *     and unknown fees requiring manual verification.
 *
 * 100% local, zero network calls, zero manuscript prose ever stored.
 */

import type { CampaignTarget, CampaignWorkProfile } from './campaignPlanner';
import type { WorkAiDisclosure } from '../tracker/types';

export interface SubmissionPacket {
  readonly fileName: string;
  readonly blindReadingDetected: boolean;
  readonly matchedBlindReviewPhrases: readonly string[];
  readonly coverLetterEn: string;
  readonly markdown: string;
}

const BLIND_REVIEW_PATTERNS: readonly RegExp[] = [
  /\bdouble[\s-]+blind(?:\s+(?:peer\s+)?review|\s+reading)?\b/i,
  /\bblind\s+(?:peer\s+)?review\b/i,
  /\bblind[\s-]+reading\b/i,
  /\banonymous\s+(?:review|reading|submission|submissions|manuscript)\b/i,
  /\banonymi[sz]ed?\s+(?:manuscript|submission|file|copy|document|review)\b/i,
  /\bremove\s+(?:your\s+|all\s+)?(?:name|identifying\s+info(?:rmation)?|author\s+info)\b/i,
  /\b(?:no|without|strip|omit)\s+(?:author\s+)?identifying\s+info(?:rmation)?\b/i,
];

export function detectBlindReviewRules(target: CampaignTarget): {
  readonly detected: boolean;
  readonly matchedPhrases: readonly string[];
} {
  const haystack = [
    target.opportunity.submissionRequirementsSummary,
    target.opportunity.rightsSummary,
    ...target.opportunity.evidence.map((e) => e.excerpt ?? ''),
  ].join(' ');

  const matched: string[] = [];
  for (const pattern of BLIND_REVIEW_PATTERNS) {
    const m = haystack.match(pattern);
    if (m !== null && m[0] !== undefined) {
      matched.push(m[0]);
    }
  }
  return {
    detected: matched.length > 0,
    matchedPhrases: matched,
  };
}

function formatFeeChecklistLine(target: CampaignTarget): string {
  const assessment = target.feeAssessment;
  switch (assessment.kind) {
    case 'free':
      return 'Confirmed Free ($0) — verify no optional tip/expedite fee is selected';
    case 'paid_usd':
      return `Confirmed $${assessment.amount} USD (estimated — confirm final checkout total on official page)`;
    case 'paid_non_usd':
      return `Confirmed ${assessment.amount} ${assessment.currency} (non-USD — manually check exchange rate & card FX fee)`;
    case 'unknown':
      return 'UNKNOWN FEE — manual verification required on official guidelines page before submitting';
  }
}

function formatDeadlineLine(target: CampaignTarget): string {
  const dl = target.opportunity.deadline;
  if (dl.kind === 'known') {
    const parsed = Date.parse(dl.at);
    return Number.isNaN(parsed)
      ? `${dl.at} (unparsed timestamp — verify on official page)`
      : `${dl.at.slice(0, 10)} (${dl.timezone})`;
  }
  return 'Unknown — verify on official guidelines page';
}

export function buildAiDisclosureSentence(aiDisclosure: WorkAiDisclosure): string {
  switch (aiDisclosure) {
    case 'none':
      return 'This work is entirely human-authored, with no AI-assisted drafting or AI editing.';
    case 'editing_only':
      return 'This work is human-authored; limited AI tools were used strictly for copy-editing/proofreading, with no AI-generated prose.';
    case 'assisted_drafting':
      return 'Per your guidelines, I disclose that AI assistance was used during drafting/preparation of this work.';
    case 'unspecified':
      return '[ACTION REQUIRED: Confirm and insert your accurate AI-use disclosure before sending. Do not claim human-only authorship unless verified.]';
  }
}

/**
 * Generate a complete, ready-to-use Submission Packet for a campaign target.
 */
export function buildSubmissionPacket(
  target: CampaignTarget,
  work: CampaignWorkProfile,
): SubmissionPacket {
  const opp = target.opportunity;
  const blindCheck = detectBlindReviewRules(target);
  const blindReadingDetected = blindCheck.detected;
  const hasAuthorName = work.authorName.trim() !== '';
  const hasAuthorBio = work.authorBio.trim() !== '';
  const safeAuthor = hasAuthorName ? work.authorName.trim() : '[Author Name Required]';
  const safeBio = hasAuthorBio
    ? work.authorBio.trim()
    : '[English Author Bio Required — insert concise 2-3 sentence third-person bio.]';

  let simultaneousSentence: string;
  if (opp.simultaneousSubmissions === 'allowed' && work.simultaneousAllowed) {
    simultaneousSentence =
      'This is a simultaneous submission, and I will notify you immediately if it is accepted elsewhere.';
  } else if (opp.simultaneousSubmissions === 'disallowed' || !work.simultaneousAllowed) {
    simultaneousSentence = 'This piece is submitted exclusively for your consideration.';
  } else {
    simultaneousSentence =
      '[ACTION REQUIRED: Confirm publisher simultaneous-submission policy before finalizing this line.]';
  }

  const aiSentence = buildAiDisclosureSentence(work.aiDisclosure);

  const coverLetterLines = [
    `Dear Editors of ${opp.publisher},`,
    '',
    `Please consider my ${work.genre} piece, "${work.title}" (${work.wordCount.toLocaleString('en-US')} words), for publication in ${opp.title}. ${simultaneousSentence}`,
    '',
    aiSentence,
    '',
    ...(blindReadingDetected
      ? [
          '[BLIND-REVIEW NOTICE: Identifying bio omitted from cover letter draft. Manually verify whether the submission portal expects bio only in a separate form field.]',
        ]
      : [safeBio]),
    '',
    'Thank you very much for your time and consideration.',
    '',
    'Sincerely,',
    blindReadingDetected
      ? '[Author name omitted here for blind review — enter only in the portal metadata field]'
      : safeAuthor,
  ];

  const coverLetterEn = coverLetterLines.join('\n');

  const slug = opp.publisher
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  const sourceLabel =
    target.source === 'synthetic_demo'
      ? 'Synthetic Demo Fixture (FICTIONAL — schema-validated only; NOT real-world publisher guidelines)'
      : target.source === 'live_oaw_peer_attested'
        ? 'Peer-attested remote OAW node (NOT independently verified by WaveHunter)'
        : target.source === 'custom_real'
          ? 'User-created custom publisher record'
          : target.source === 'built_in_real'
            ? 'Locally curated WaveHunter real publisher catalog'
            : undefined;

  const markdown = [
    `# ${target.source === 'synthetic_demo' ? '[SYNTHETIC DEMO — FICTIONAL] ' : ''}Submission Packet — ${opp.publisher} (Wave ${target.wave})`,
    '',
    `- **Opportunity**: ${opp.title}`,
    ...(sourceLabel !== undefined ? [`- **Source Provenance**: ${sourceLabel}`] : []),
    `- **Official Submission URL**: ${opp.officialSubmissionUrl}`,
    `- **Work**: "${work.title}" (${work.genre}, ${work.wordCount.toLocaleString('en-US')} words)`,
    `- **AI Disclosure State**: \`${work.aiDisclosure}\``,
    `- **Campaign Fit Score**: ${target.score.total}/100 (${target.waveReason})`,
    `- **Blind-Review Detection**: ${
      blindReadingDetected
        ? `DETECTED (${blindCheck.matchedPhrases.join(', ')}) — manual manuscript anonymization still required`
        : 'Not detected in recorded excerpts (still verify on official guidelines page)'
    }`,
    '',
    ...(target.warnings.length > 0
      ? [
          '## Warnings Requiring Manual Verification',
          '',
          ...target.warnings.map((w) => `- ⚠️ ${w}`),
          '',
        ]
      : []),
    '## Pre-Flight Checklist',
    '',
    ...(target.source === 'synthetic_demo'
      ? [
          `- [ ] **Fictional Demo Fixture Notice**: ${opp.publisher} is a synthetic demo fixture (schema-validated only, NOT a real publisher). Do not send real manuscripts or payments.`,
        ]
      : []),
    ...(target.source === 'live_oaw_peer_attested'
      ? [
          `- [ ] **Peer-Attested Identity Check**: Confirm this remote OAW node is legitimately operated by ${opp.publisher} and verify the official submission URL independently before submitting.`,
        ]
      : []),
    `- [ ] Word count verified locally: **${work.wordCount.toLocaleString('en-US')} words**`,
    `- [ ] Submission fee: **${formatFeeChecklistLine(target)}**`,
    `- [ ] Deadline / window verified: **${formatDeadlineLine(target)}**`,
    `- [ ] Simultaneous submissions policy: **${opp.simultaneousSubmissions}**`,
    `- [ ] AI policy status: **${opp.aiPolicy.status}** (work state: \`${work.aiDisclosure}\`)`,
    `- [ ] Rights summary reviewed: ${opp.rightsSummary || 'Verify directly on official guidelines page.'}`,
    ...(!hasAuthorName && !blindReadingDetected
      ? ['- [ ] Fill in your author name in the cover letter sign-off before sending.']
      : []),
    ...(!hasAuthorBio && !blindReadingDetected
      ? ['- [ ] Fill in your concise English author bio before sending.']
      : []),
    ...(blindReadingDetected
      ? [
          '- [ ] **Manual Blind-Review Check 1**: Remove your name, email, and address from the manuscript first page, headers, and footers.',
          '- [ ] **Manual Blind-Review Check 2**: Strip author metadata/properties from the `.docx`/`.pdf` file and remove your name from the filename.',
          '- [ ] **Manual Blind-Review Check 3**: Check the text for self-identifying acknowledgments or citations.',
        ]
      : []),
    '',
    '## Tailored English Cover Letter Draft',
    '',
    '```text',
    coverLetterEn,
    '```',
    '',
    '---',
    '_Generated 100% locally by WaveHunter Campaign Studio. Manuscript prose is never uploaded or stored._',
    '',
  ].join('\n');

  return {
    fileName: `${target.source === 'synthetic_demo' ? 'SYNTHETIC-DEMO-' : ''}submission-packet-${slug || 'market'}-wave${target.wave}.md`,
    blindReadingDetected,
    matchedBlindReviewPhrases: blindCheck.matchedPhrases,
    coverLetterEn,
    markdown,
  };
}
