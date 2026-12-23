/**
 * Actionable Submission Packet Builder.
 *
 * Generates a copy- and download-ready Markdown Submission Packet for any
 * campaign target: tailored English cover letter (automatically anonymizing
 * when blind-reading rules are detected), structured pre-flight checklist,
 * and verified official submission URL. 100% local, zero network calls.
 */

import type { CampaignTarget, CampaignWorkProfile } from './campaignPlanner';

export interface SubmissionPacket {
  readonly fileName: string;
  readonly blindReadingDetected: boolean;
  readonly coverLetterEn: string;
  readonly markdown: string;
}

const BLIND_READING_PATTERN =
  /\b(blind\s*reading|anonymous|anonymized|remove\s+your\s+name|no\s+identifying)\b/i;

function detectBlindReading(target: CampaignTarget): boolean {
  const haystack = [
    target.opportunity.submissionRequirementsSummary,
    ...target.opportunity.evidence.map((e) => e.excerpt ?? ''),
  ].join(' ');
  return BLIND_READING_PATTERN.test(haystack);
}

function formatFeeLine(target: CampaignTarget): string {
  const fee = target.opportunity.fee;
  if (fee.kind === 'known') {
    return fee.amount === 0 ? 'Free ($0)' : `${fee.amount} ${fee.currency}`;
  }
  return 'Unknown — verify on official guidelines page';
}

function formatDeadlineLine(target: CampaignTarget): string {
  const dl = target.opportunity.deadline;
  if (dl.kind === 'known') return `${dl.at.slice(0, 10)} (${dl.timezone})`;
  return 'Unknown — verify on official guidelines page';
}

/**
 * Generate a complete, ready-to-use Submission Packet for a campaign target.
 */
export function buildSubmissionPacket(
  target: CampaignTarget,
  work: CampaignWorkProfile,
): SubmissionPacket {
  const opp = target.opportunity;
  const blindReadingDetected = detectBlindReading(target);
  const safeAuthor = work.authorName.trim() || '[Your Name]';
  const safeBio =
    work.authorBio.trim() || '[Insert concise 2-3 sentence third-person literary bio in English.]';

  const simultaneousSentence =
    opp.simultaneousSubmissions === 'allowed' && work.simultaneousAllowed
      ? 'This is a simultaneous submission, and I will notify you immediately if it is accepted elsewhere.'
      : 'This piece is submitted exclusively for your consideration.';

  const aiSentence = work.aiAssisted
    ? 'Per your guidelines, I disclose that limited AI assistance was used during preparation.'
    : 'This work is entirely human-authored with no AI-generated prose.';

  const coverLetterLines = [
    `Dear Editors of ${opp.publisher},`,
    '',
    `Please consider my ${work.genre} piece, "${work.title}" (${work.wordCount.toLocaleString('en-US')} words), for publication in ${opp.title}. ${simultaneousSentence}`,
    '',
    aiSentence,
    '',
    ...(blindReadingDetected
      ? [
          '[BLIND READING MODE: Author name & identifying bio omitted from manuscript body and cover letter per journal guidelines.]',
        ]
      : [safeBio]),
    '',
    'Thank you very much for your time and consideration.',
    '',
    'Sincerely,',
    blindReadingDetected ? '[Omitted for blind reading — enter in portal form only]' : safeAuthor,
  ];

  const coverLetterEn = coverLetterLines.join('\n');

  const slug = opp.publisher
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

  const markdown = [
    `# Submission Packet — ${opp.publisher} (Wave ${target.wave})`,
    '',
    `- **Opportunity**: ${opp.title}`,
    `- **Official Submission URL**: ${opp.officialSubmissionUrl}`,
    `- **Work**: "${work.title}" (${work.genre}, ${work.wordCount.toLocaleString('en-US')} words)`,
    `- **Campaign Fit Score**: ${target.score.total}/100 (${target.waveReason})`,
    `- **Blind-Reading Mode**: ${blindReadingDetected ? 'ENABLED (identifying info stripped)' : 'Standard'}`,
    '',
    '## Pre-Flight Checklist',
    '',
    `- [ ] Word count verified locally: **${work.wordCount.toLocaleString('en-US')} words**`,
    `- [ ] Reading fee verified: **${formatFeeLine(target)}**`,
    `- [ ] Deadline / window verified: **${formatDeadlineLine(target)}**`,
    `- [ ] Simultaneous submissions policy: **${opp.simultaneousSubmissions}**`,
    `- [ ] AI policy status: **${opp.aiPolicy.status}**`,
    `- [ ] Rights summary reviewed: ${opp.rightsSummary || 'Verify directly on official guidelines page.'}`,
    ...(blindReadingDetected
      ? [
          '- [ ] **Blind reading**: Confirm author name, email, and headers are removed from manuscript file.',
        ]
      : []),
    '',
    '## Tailored English Cover Letter',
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
    fileName: `submission-packet-${slug || 'market'}-wave${target.wave}.md`,
    blindReadingDetected,
    coverLetterEn,
    markdown,
  };
}
