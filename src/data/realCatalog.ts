/**
 * Curated real-publisher literary submission catalog for WaveHunter.
 *
 * IMPORTANT:
 * - Strictly separate from `src/data/demoCatalog.ts` and `src/publisherNode/fixtures.ts`.
 * - Every record below represents a real English-language literary publication
 *   verified directly against its official publisher guidelines or official
 *   submission portal on 2026-12-22T07:34:00Z.
 * - Missing, unstated, expired, stale, or conflicting official facts are
 *   preserved conservatively (`unknown`, `closed`, `stale`, or `disputed`) and
 *   are NEVER inferred or silently defaulted.
 */

import type { Opportunity, OpportunityCatalog } from '../domain/opportunity';
import type { ValidationResult } from '../domain/validation';
import { validateCatalog } from '../domain/validation';
import type { EligibilityEvidence } from '../eligibility/engine';
import type { SchedulerEvidence } from '../scheduler/scheduler';

const VERIFIED_AT = '2026-12-22T07:34:00Z';
const METHOD = 'Direct inspection of official publisher guidelines page';

export interface RealCheckableEntry {
  readonly sourceKind: 'real_publisher';
  readonly opportunity: Opportunity;
  readonly eligibilityEvidence: readonly EligibilityEvidence[];
  readonly schedulerEvidence: readonly SchedulerEvidence[];
}

const REAL_CATALOG_RAW: unknown = {
  provenance: {
    kind: 'verified_live',
    note: 'Curated real literary submission opportunities verified directly against official publisher guidelines on 2026-12-22. Unstated, expired, stale, or conflicting policies are preserved explicitly; synthetic demo fixtures remain strictly separate.',
  },
  opportunities: [
    // -----------------------------------------------------------------------
    // Speculative Fiction, Science Fiction & Fantasy (9 publications)
    // -----------------------------------------------------------------------
    {
      id: 'real-uncanny-magazine',
      publisher: 'Uncanny Magazine',
      title: 'Uncanny Magazine — Speculative Fiction',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'speculative'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: 750, max: 10000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'unknown',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'Does not accept any submissions written with artificial intelligence or similar technologies.',
        sourceUrl: 'https://www.uncannymagazine.com/submissions/',
      },
      rightsSummary:
        'Unknown full rights schedule; guidelines note payment of $0.10/word includes audio rights.',
      officialSubmissionUrl: 'https://www.uncannymagazine.com/submissions/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Currently closed to all submissions. When open, accepts original unpublished speculative fiction (750–10,000 words) via Moksha in Modern Manuscript Format (.rtf, .doc, .docx). Language, fee, rights schedule, and simultaneous submission policy are not explicitly quoted in the stored excerpt.',
      evidence: [
        {
          sourceId: 'ev-uncanny-status',
          sourceUrl: 'https://www.uncannymagazine.com/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status'],
          verificationMethod: METHOD,
          excerpt: 'Uncanny Magazine is CLOSED to all submissions.',
        },
        {
          sourceId: 'ev-uncanny-rules',
          sourceUrl: 'https://www.uncannymagazine.com/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['genres', 'wordCount', 'previouslyPublished'],
          verificationMethod: METHOD,
          excerpt: 'original, unpublished speculative fiction stories between 750-10,000 words.',
        },
        {
          sourceId: 'ev-uncanny-ai',
          sourceUrl: 'https://www.uncannymagazine.com/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['aiPolicy'],
          verificationMethod: METHOD,
          excerpt:
            'Uncanny Magazine does not accept any submissions written with artificial intelligence or similar technologies.',
        },
      ],
    },
    {
      id: 'real-apex-magazine',
      publisher: 'Apex Book Company',
      title: 'Apex Magazine — General Speculative Fiction',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'flash', 'speculative'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 9000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'unknown',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Rejects AI-generated or AI-assisted writing.',
        sourceUrl: 'https://www.apexbookcompany.com/pages/apex-magazine-submissions',
      },
      rightsSummary:
        'First world English rights (full contract templates linked externally on Moksha).',
      officialSubmissionUrl: 'https://www.apexbookcompany.com/pages/apex-magazine-submissions',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'General fiction opens in odd months only (closed in December). Accepts original unpublished horror, SF, fantasy, and slipstream up to 9,000 words via Moksha. Fee and general simultaneous submission policy not stated on main page.',
      evidence: [
        {
          sourceId: 'ev-apex-status',
          sourceUrl: 'https://www.apexbookcompany.com/pages/apex-magazine-submissions',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status'],
          verificationMethod: METHOD,
          excerpt:
            'Submissions closed this month. Our submissions window opens in odd months only. We are closed in February, April, June, August, October & December.',
        },
        {
          sourceId: 'ev-apex-rules',
          sourceUrl: 'https://www.apexbookcompany.com/pages/apex-magazine-submissions',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['wordCount', 'previouslyPublished'],
          verificationMethod: METHOD,
          excerpt: 'Original, unpublished stories up to 9,000 words.',
        },
        {
          sourceId: 'ev-apex-ai',
          sourceUrl: 'https://www.apexbookcompany.com/pages/apex-magazine-submissions',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['aiPolicy'],
          verificationMethod: METHOD,
          excerpt: 'AI-generated or AI-assisted writing. Rights / First world English',
        },
      ],
    },
    {
      id: 'real-beneath-ceaseless-skies',
      publisher: 'Firkin Press',
      title: 'Beneath Ceaseless Skies — Literary Adventure Fantasy',
      opportunityType: 'magazine',
      status: 'unknown',
      genres: ['fiction', 'speculative', 'literary'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 15000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'conditional',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'Rejects stories crafted or edited with AI apps, including AI-based grammar checks.',
        sourceUrl: 'https://beneath-ceaseless-skies.com/submissions/',
      },
      rightsSummary:
        'First World Serial, First World Electronic, Non-Exclusive World Audio, Non-Exclusive World Anthology Reprint Rights (180-day exclusivity).',
      officialSubmissionUrl: 'https://beneath-ceaseless-skies.com/submissions/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'stale',
      submissionRequirementsSummary:
        'Guidelines page was last updated 2023-03-15 and does not explicitly state current open/closed status; marked stale for manual check. Email .doc or .rtf in Standard Manuscript Format; strongly prefers under 15,000 words.',
      evidence: [
        {
          sourceId: 'ev-bcs-updated',
          sourceUrl: 'https://beneath-ceaseless-skies.com/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          publishedOrUpdatedAt: '2023-03-15T00:00:00Z',
          claimFields: ['wordCount'],
          verificationMethod: METHOD,
          excerpt:
            'These Guidelines last updated 03/15/23: giving our policy on stories crafted using generative AI. We strongly prefer under 15,000 words.',
        },
        {
          sourceId: 'ev-bcs-policies',
          sourceUrl: 'https://beneath-ceaseless-skies.com/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          publishedOrUpdatedAt: '2023-03-15T00:00:00Z',
          claimFields: ['simultaneousSubmissions', 'previouslyPublished', 'aiPolicy'],
          verificationMethod: METHOD,
          excerpt:
            'We DO accept these, but ONLY if you state in your cover letter that your submission is simultaneous. We publish only originals. We are not interested in any story where AI apps edited any portion.',
        },
      ],
    },
    {
      id: 'real-asimovs-science-fiction',
      publisher: 'Must Read Magazines',
      title: "Asimov's Science Fiction — Short Fiction & Poetry",
      opportunityType: 'magazine',
      status: 'unknown',
      genres: ['fiction', 'poetry', 'speculative'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: 1000, max: 20000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'disallowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Will not consider any submissions written, developed, or assisted by AI tools.',
        sourceUrl: 'https://asimovs.com/contact-us/writers-guidelines/',
      },
      rightsSummary:
        'Exclusive first English-language publication rights for one year, plus non-exclusive archive, translation, and anthology rights.',
      officialSubmissionUrl: 'https://asimovs.com/contact-us/writers-guidelines/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Submit via Online Submissions System or postal mail (.doc, .docx, .rtf in Shunn format). Seldom buys stories under 1,000 or over 20,000 words; no reprints or simultaneous submissions. Explicit current open/closed status and fee not stated.',
      evidence: [
        {
          sourceId: 'ev-asimovs-words',
          sourceUrl: 'https://asimovs.com/contact-us/writers-guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['wordCount'],
          verificationMethod: METHOD,
          excerpt:
            "We seldom buy stories shorter than 1,000 words or longer than 20,000 words, and we don't serialize novels.",
        },
        {
          sourceId: 'ev-asimovs-sim',
          sourceUrl: 'https://asimovs.com/contact-us/writers-guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'previouslyPublished'],
          verificationMethod: METHOD,
          excerpt: 'We do not publish reprints, and we do not accept simultaneous submissions.',
        },
        {
          sourceId: 'ev-asimovs-ai',
          sourceUrl: 'https://asimovs.com/contact-us/writers-guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['aiPolicy', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'We will not consider any submissions written, developed, or assisted by these tools. Exclusive first English-language publication rights for one year.',
        },
      ],
    },
    {
      id: 'real-analog-science-fiction',
      publisher: 'Must Read Magazines',
      title: 'Analog Science Fiction and Fact — Short Fiction',
      opportunityType: 'magazine',
      status: 'unknown',
      genres: ['fiction', 'poetry', 'nonfiction', 'speculative'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 20000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'disallowed',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Will not consider any submissions written, developed, or assisted by AI tools.',
        sourceUrl: 'https://www.analogsf.com/contact-us/writers-guidelines/',
      },
      rightsSummary:
        'Exclusive first English-language publication rights for one year, plus non-exclusive archive, translation, and anthology rights.',
      officialSubmissionUrl: 'https://www.analogsf.com/contact-us/writers-guidelines/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Submit via electronic system or postal mail in Shunn format (.doc, .docx, .rtf). Short fiction up to ~20,000 words; no simultaneous submissions. Explicit current open/closed status, fee, and reprint rule not stated.',
      evidence: [
        {
          sourceId: 'ev-analog-words',
          sourceUrl: 'https://www.analogsf.com/contact-us/writers-guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['wordCount'],
          verificationMethod: METHOD,
          excerpt:
            'short fiction (up to approximately 20,000 words), 6 cents per word for serials (40,000-80,000 words), 9 cents per word for fact articles',
        },
        {
          sourceId: 'ev-analog-sim',
          sourceUrl: 'https://www.analogsf.com/contact-us/writers-guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'aiPolicy', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'No simultaneous submissions, please. We will not consider any submissions written, developed, or assisted by these tools. Exclusive first English-language publication rights for one year.',
        },
      ],
    },
    {
      id: 'real-khoreo-magazine',
      publisher: 'khoreo magazine, Inc.',
      title: 'khōréō — Speculative Fiction (Immigrant & Diaspora Writers)',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'flash', 'speculative', 'translation'],
      languages: ['en'],
      deadline: {
        kind: 'known',
        at: '2026-11-30T23:59:59Z',
        timezone: 'UTC',
      },
      wordCount: { kind: 'known', min: null, max: 5000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'conditional',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Does not accept AI-generated submissions.',
        sourceUrl: 'https://www.khoreomag.com/submissions-fiction/',
      },
      rightsSummary:
        'Non-exclusive first-world English digital/ebook/print rights; anthology reprint within 24 months; web archive & audio for at least 36 months.',
      officialSubmissionUrl: 'https://www.khoreomag.com/submissions-fiction/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Latest listed fiction cycle (Nov 1–30, 2026) has closed; 2027 dates not yet posted. Open to immigrant and diaspora writers via Moksha in Shunn format (flash <=1,500 words; short story 1,501–5,000 words). Fee not stated.',
      evidence: [
        {
          sourceId: 'ev-khoreo-window',
          sourceUrl: 'https://www.khoreomag.com/submissions-fiction/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'deadline'],
          verificationMethod: METHOD,
          excerpt: 'Our next fiction submission cycle runs November 1, 2026 to November 30, 2026.',
        },
        {
          sourceId: 'ev-khoreo-rules',
          sourceUrl: 'https://www.khoreomag.com/submissions-fiction/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['wordCount', 'previouslyPublished', 'aiPolicy'],
          verificationMethod: METHOD,
          excerpt:
            'stories <=1,500 words should go into our flash queue, while stories 1,501-5,000 words should go into the short story queue. We do not accept reprints, or AI-generated submissions.',
        },
        {
          sourceId: 'ev-khoreo-sim',
          sourceUrl: 'https://www.khoreomag.com/submissions-fiction/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions'],
          verificationMethod: METHOD,
          excerpt:
            'If the piece is a simultaneous submission, please let us know in your cover letter and withdraw the piece immediately if it is accepted elsewhere.',
        },
      ],
    },
    {
      id: 'real-shoreline-of-infinity',
      publisher: 'Shoreline of Infinity',
      title: 'Shoreline of Infinity — Science Fiction',
      opportunityType: 'magazine',
      status: 'unknown',
      genres: ['fiction', 'speculative'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 6000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'conditional',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: { status: 'unknown' },
      rightsSummary:
        'First digital, print, and audio world rights in English with 9-month exclusivity; retains back-issue and anthology rights.',
      officialSubmissionUrl: 'https://www.shorelineofinfinity.com/submissions/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'needs_review',
      submissionRequirementsSummary:
        'Lists themed call for Issue 41 (June 2027) without explicit open/close dates; submit one SF story up to 6,000 words via Duosuma (.doc/.docx). Fee, English reprint policy, and AI policy not stated.',
      evidence: [
        {
          sourceId: 'ev-shoreline-call',
          sourceUrl: 'https://www.shorelineofinfinity.com/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['wordCount'],
          verificationMethod: METHOD,
          excerpt:
            'Call for stories for Shoreline of Infinity 41, to be published in June 2027. Length / A maximum of 6,000 words.',
        },
        {
          sourceId: 'ev-shoreline-sim',
          sourceUrl: 'https://www.shorelineofinfinity.com/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'We accept simultaneous submissions, but do tell us immediately if you want to withdraw a submission. we buy first digital, print and audio world rights in English, but after 9 months of original publication',
        },
      ],
    },
    {
      id: 'real-reckoning-press',
      publisher: 'Reckoning Press',
      title: 'Reckoning — Environmental Justice Short Fiction',
      opportunityType: 'magazine',
      status: 'closed',
      genres: [
        'fiction',
        'flash',
        'poetry',
        'nonfiction',
        'translation',
        'speculative',
        'literary',
      ],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: 0, max: 15000 },
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'conditional',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'Rejects work created or edited in any part by LLM-based apps including ChatGPT, Claude, Copilot, and Grammarly.',
        sourceUrl: 'https://reckoning.press/submit/',
      },
      rightsSummary:
        'Unknown full contract terms on main guidelines page (sample contract linked externally).',
      officialSubmissionUrl: 'https://reckoning.press/submit/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Closed for general short fiction (>1,200 words), poetry, nonfiction, and art until January 2027 (special flash issue <=1,200 words open through Jan 15). Never charges submission fees; submit via Moksha.',
      evidence: [
        {
          sourceId: 'ev-reckoning-status',
          sourceUrl: 'https://reckoning.press/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'We are currently closed to submissions of short fiction longer than 1200 words, poetry, creative nonfiction, and art. We will open again in January 2027! There are never any fees to submit.',
        },
        {
          sourceId: 'ev-reckoning-rules',
          sourceUrl: 'https://reckoning.press/submit/fiction/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['wordCount', 'simultaneousSubmissions', 'aiPolicy'],
          verificationMethod: METHOD,
          excerpt:
            'Length: 0 - 15,000 words (query for longer). We do accept simultaneous submissions, but please let us know immediately if your work is accepted elsewhere. We do not accept work that was created or edited in any part by an LLM-based app.',
        },
      ],
    },
    {
      id: 'real-the-deadlands',
      publisher: 'Psychopomp',
      title: 'The Deadlands — Death-Focused Fiction, Poetry & Nonfiction',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'poetry', 'nonfiction', 'translation', 'speculative', 'literary'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: 0, max: 5000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'disallowed',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Does not accept any kind of AI-generated fiction.',
        sourceUrl: 'https://psychopomp.com/deadlands/guidelines/',
      },
      rightsSummary:
        'First English serial rights, 6 months exclusivity from publication, web archive right, and annual book print right.',
      officialSubmissionUrl: 'https://psychopomp.com/deadlands/guidelines/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Currently closed for original fiction, nonfiction, and poetry (2027 schedule pending). Hard 5,000-word limit for fiction; no simultaneous or multiple submissions. Fee and reprint policy not quoted in stored excerpt.',
      evidence: [
        {
          sourceId: 'ev-deadlands-status',
          sourceUrl: 'https://psychopomp.com/deadlands/guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'wordCount'],
          verificationMethod: METHOD,
          excerpt:
            'Fiction / Closed. The Deadlands accepts stories up to 5000 words. This is a hard limit—do not query stories above this length. There is no minimum length.',
        },
        {
          sourceId: 'ev-deadlands-policies',
          sourceUrl: 'https://psychopomp.com/deadlands/guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'aiPolicy', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'No multiple submissions or simultaneous submissions. We are absolutely not interested in any kind of AI-generated fiction. Six months of exclusivity / First English serial rights.',
        },
      ],
    },
    // -----------------------------------------------------------------------
    // Literary Fiction & Short Stories (9 publications)
    // -----------------------------------------------------------------------
    {
      id: 'real-one-story',
      publisher: 'One Story',
      title: 'One Story — Literary Short Fiction',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['fiction'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: 3000, max: 8000 },
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'Does not consider stories created with intentional, active use of generative AI tools at any stage.',
        sourceUrl: 'https://one-story.com/write/submit-a-story/',
      },
      rightsSummary:
        'First North American serial rights ($500 + 25 contributor copies); all rights revert to the author following publication.',
      officialSubmissionUrl: 'https://one-story.com/write/submit-a-story/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Open until the submission cap is reached (no fixed closing date). Free online submission via Submittable (.doc/.docx) for stories between 3,000 and 8,000 words; simultaneous submissions allowed with immediate withdrawal if accepted elsewhere.',
      evidence: [
        {
          sourceId: 'ev-onestory-status',
          sourceUrl: 'https://one-story.com/write/submit-a-story/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'genres', 'wordCount'],
          verificationMethod: METHOD,
          excerpt:
            'Submissions Are Open. Our fall submission window is open and will close once we reach our submission cap. Because of our format, we can only accept stories between 3,000 and 8,000 words.',
        },
        {
          sourceId: 'ev-onestory-fee',
          sourceUrl: 'https://one-story.com/read/one-story/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['fee'],
          verificationMethod: METHOD,
          excerpt: 'Writers can submit their work to One Story for free online.',
        },
        {
          sourceId: 'ev-onestory-policies',
          sourceUrl: 'https://one-story.com/write/submit-a-story/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'aiPolicy', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'Yes, but please withdraw your submission immediately if your submission is accepted for publication elsewhere. One Story does not consider stories created with generative AI tools at any stage. One Story pays $500 for first North American serial rights.',
        },
      ],
    },
    {
      id: 'real-ploughshares',
      publisher: 'Ploughshares (Emerson College)',
      title: 'Ploughshares — Regular Prose & Poetry',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'nonfiction', 'poetry', 'translation', 'literary'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 6500 },
      fee: { kind: 'known', amount: 3.75, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'All writing and translation must be human-authored; no AI tools to draft, generate, or fact-check.',
        sourceUrl: 'https://pshares.org/submit/submit-writing/',
      },
      rightsSummary:
        'Unknown specific serial/publishing rights on guidelines page (payment terms: $45/printed page, $90 min, $450 max).',
      officialSubmissionUrl: 'https://pshares.org/submit/submit-writing/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Annual reading period runs June 1 to November 15 at 5:00pm ET (closed as of Dec 2026). Online submissions carry a $3.75 service fee (free for subscribers); regular prose up to 6,500 words (Fall Longform up to 15,000 words).',
      evidence: [
        {
          sourceId: 'ev-ploughshares-window',
          sourceUrl: 'https://pshares.org/submit/submit-writing/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'wordCount', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'The Reading Period is open from June 1 to November 15 at 5:00pm ET. Please submit one prose piece up to 6,500 words or 3-5 pages of poetry. There is a $3.75 service fee for online submissions.',
        },
        {
          sourceId: 'ev-ploughshares-policies',
          sourceUrl: 'https://pshares.org/submit/submit-writing/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'previouslyPublished', 'aiPolicy'],
          verificationMethod: METHOD,
          excerpt:
            'Simultaneous submissions to other journals are welcome. We do not consider: Previously published work. All writing and translation must be human-authored.',
        },
      ],
    },
    {
      id: 'real-agni-magazine',
      publisher: 'Boston University (AGNI Magazine)',
      title: 'AGNI — Fiction, Nonfiction, Poetry & Translation',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'nonfiction', 'poetry', 'translation', 'flash', 'literary'],
      languages: ['en'],
      deadline: {
        kind: 'known',
        at: '2027-05-31T23:59:00-04:00',
        timezone: 'America/New_York',
      },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'known', amount: 3, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Will not consider work produced in whole or in part by a large language model.',
        sourceUrl: 'https://agnionline.bu.edu/submit/',
      },
      rightsSummary:
        'First worldwide serial rights; copyright remains with the author ($30/printed page prose, $50/page poetry, max $300).',
      officialSubmissionUrl: 'https://agnionline.bu.edu/submit/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Closed between Dec 15 and Jan 15; reopens Jan 15 through May 31 (11:59 p.m. Eastern). $3 online fee via Subfolio (free by mail; fee waivers available); no hard word limit; English or translated into English only.',
      evidence: [
        {
          sourceId: 'ev-agni-window',
          sourceUrl: 'https://agnionline.bu.edu/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'deadline', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'open for two reading periods a year—from September 1st through December 15th (11:59 p.m. Eastern Time), and again from January 15th through May 31st (11:59 p.m. Eastern). Each submission costs $3 when sent through our online portal.',
        },
        {
          sourceId: 'ev-agni-policies',
          sourceUrl: 'https://agnionline.bu.edu/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: [
            'simultaneousSubmissions',
            'previouslyPublished',
            'aiPolicy',
            'rightsSummary',
          ],
          verificationMethod: METHOD,
          excerpt:
            'You are welcome to submit the same work to other magazines simultaneously. We will not consider writing that has already been published in English. We will not consider work produced, in whole or in part, by a large language model. We buy first worldwide serial rights.',
        },
      ],
    },
    {
      id: 'real-kenyon-review',
      publisher: 'Kenyon College (The Kenyon Review)',
      title: 'The Kenyon Review — General Submissions',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'nonfiction', 'poetry', 'flash', 'translation', 'literary'],
      languages: ['en'],
      deadline: {
        kind: 'known',
        at: '2026-09-30T23:59:59Z',
        timezone: 'UTC',
      },
      wordCount: { kind: 'known', min: null, max: 7500 },
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: { status: 'unknown' },
      rightsSummary:
        'Authors retain copyright; specific serial/license rights terms not detailed on guidelines page.',
      officialSubmissionUrl: 'https://kenyonreview.org/submit/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        '2026 general reading window (Sept 1–30, 2026) has closed; 2027 dates not yet posted. No reading fee; fiction/essays up to 7,500 words (flash up to 1,000 words). AI policy not stated on guidelines page.',
      evidence: [
        {
          sourceId: 'ev-kr-window',
          sourceUrl: 'https://kenyonreview.org/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'deadline', 'wordCount', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'Our Submissions portal will be open between September 1 and September 30, 2026. fiction and essays (up to 7,500 words). We do not charge a reading fee for general submissions.',
        },
        {
          sourceId: 'ev-kr-policies',
          sourceUrl: 'https://kenyonreview.org/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'previouslyPublished'],
          verificationMethod: METHOD,
          excerpt:
            'Simultaneous Submissions are permitted. We do not accept: previously published material. Authors retain copyright to their work published in The Kenyon Review.',
        },
      ],
    },
    {
      id: 'real-american-short-fiction',
      publisher: 'American Short Fiction',
      title: 'American Short Fiction — Regular Fiction Submissions',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['fiction', 'literary', 'translation'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'known', amount: 3, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'All submitted work must be entirely human created; no work created or revised using generative AI.',
        sourceUrl: 'https://americanshortfiction.org/submityourwork/',
      },
      rightsSummary: 'First serial rights; all rights revert to the author upon publication.',
      officialSubmissionUrl: 'https://americanshortfiction.org/submityourwork/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Open September through December (Submittable lists closing Jan 1, 2027 10:00 PM without explicit timezone, so exact deadline timezone is preserved as unknown). $3 fee via Submittable; no set word limit; English only.',
      evidence: [
        {
          sourceId: 'ev-asf-status',
          sourceUrl: 'https://americanshortfiction.org/submityourwork/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'languages', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'Unsolicited submissions will be accepted from September through December. All manuscripts must be written in English. Pay the $3 submission fee before submitting your work.',
        },
        {
          sourceId: 'ev-asf-policies',
          sourceUrl: 'https://americanshortfiction.org/submityourwork/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: [
            'simultaneousSubmissions',
            'previouslyPublished',
            'aiPolicy',
            'rightsSummary',
          ],
          verificationMethod: METHOD,
          excerpt:
            'We will read and consider simultaneous submissions. Short fiction must be original and previously unpublished. All submitted work must be entirely human created. American Short Fiction purchases first serial rights.',
        },
      ],
    },
    {
      id: 'real-electric-literature',
      publisher: 'Electric Literature',
      title: 'Electric Literature — Recommended Reading & The Commuter',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'flash', 'poetry', 'nonfiction', 'literary'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: 2000, max: 10000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Does not accept work created or revised using generative AI in any category.',
        sourceUrl: 'https://electricliterature.submittable.com/',
      },
      rightsSummary:
        'Unknown specific serial/license terms for Recommended Reading ($300 payment) and The Commuter ($100 payment) on portal page.',
      officialSubmissionUrl: 'https://electricliterature.submittable.com/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'disputed',
      submissionRequirementsSummary:
        'General submissions currently closed (members may submit year-round). Marked disputed because the official Submittable page states conflicting Recommended Reading word limits (2,000–10,000 words vs. 2,000–8,000 words in Volunteer Reader section).',
      evidence: [
        {
          sourceId: 'ev-el-status',
          sourceUrl: 'https://electricliterature.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status'],
          verificationMethod: METHOD,
          excerpt:
            'There are presently no open calls for submissions. Members of Electric Literature can submit year round.',
        },
        {
          sourceId: 'ev-el-wc-a',
          sourceUrl: 'https://electricliterature.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['wordCount'],
          verificationMethod: METHOD,
          excerpt: 'Recommended Reading publishes fiction between 2,000 and 10,000 words.',
        },
        {
          sourceId: 'ev-el-wc-b',
          sourceUrl: 'https://electricliterature.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['wordCount'],
          verificationMethod: METHOD,
          excerpt: 'ranging in length from 2,000 to 8,000 words',
        },
        {
          sourceId: 'ev-el-policies',
          sourceUrl: 'https://electricliterature.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'previouslyPublished', 'aiPolicy'],
          verificationMethod: METHOD,
          excerpt:
            'Simultaneous submissions are accepted. Work previously published in any form cannot be considered. we do not accept work that was created or revised using generative AI in any category.',
        },
      ],
    },
    {
      id: 'real-the-sun-magazine',
      publisher: 'The Sun',
      title: 'The Sun Magazine — Essays, Fiction & Poetry',
      opportunityType: 'magazine',
      status: 'unknown',
      genres: ['fiction', 'nonfiction', 'poetry', 'literary'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'known', amount: 2.5, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Does not accept submissions created by or with the assistance of AI at any step.',
        sourceUrl: 'https://www.thesunmagazine.org/submit/essays-fiction-poetry',
      },
      rightsSummary: 'One-time print and online publishing rights ($200 and up upon publication).',
      officialSubmissionUrl: 'https://www.thesunmagazine.org/submit/essays-fiction-poetry',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'needs_review',
      submissionRequirementsSummary:
        'Monthly cap may close the online form mid-month (reopens on the 1st of each month), so live status is preserved as unknown. $2.50 online fee via Submittable (free by postal mail); no formal word limit (tends <=7,000 words).',
      evidence: [
        {
          sourceId: 'ev-sun-cap',
          sourceUrl: 'https://www.thesunmagazine.org/submit/essays-fiction-poetry',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['languages', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'We consider English-language submissions from anywhere in the world. A $2.50 submission fee for online submissions helps defray our expenses. No fee is required for submissions sent by mail.',
        },
        {
          sourceId: 'ev-sun-policies',
          sourceUrl: 'https://www.thesunmagazine.org/submit/essays-fiction-poetry',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'aiPolicy', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'We are happy to consider manuscripts that have also been submitted elsewhere. We do not accept submissions created by or with the assistance of AI at any step in the process. We purchase one-time print and online publishing rights.',
        },
      ],
    },
    {
      id: 'real-conjunctions',
      publisher: 'Conjunctions',
      title: 'Conjunctions — Print Issue Submissions',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['fiction', 'poetry', 'nonfiction', 'translation', 'literary'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'known', amount: 4, currency: 'USD' },
      simultaneousSubmissions: 'unknown',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'conditional',
        summary:
          'Must be written entirely by a human author; rare exception only for intentional, artistic, transparent engagement with AI (must disclose).',
        sourceUrl: 'https://conjunctions.com/about/submit/',
      },
      rightsSummary:
        'Unknown — publishing rights terms are not stated on the official submission guidelines page.',
      officialSubmissionUrl: 'https://conjunctions.com/about/submit/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Closed as of Dec 2026; Spring 2027 print issue (Conjunctions:87, Walking) opens Jan 4, 2027 and closes Feb 1, 2027 (timezone not stated). $4 Submittable fee (waivers available); no official word limit; simultaneous submission policy not stated.',
      evidence: [
        {
          sourceId: 'ev-conjunctions-window',
          sourceUrl: 'https://conjunctions.com/about/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'languages', 'fee', 'previouslyPublished'],
          verificationMethod: METHOD,
          excerpt:
            'Submissions for our Spring 2027 print issue, Conjunctions:87, Walking will open on Monday, January 4, 2027 and close on Monday, February 1, 2027. All submissions must be in English and previously unpublished. waive our $4 fee',
        },
        {
          sourceId: 'ev-conjunctions-ai',
          sourceUrl: 'https://conjunctions.com/about/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['aiPolicy'],
          verificationMethod: METHOD,
          excerpt:
            'Generative AI tools may not be used to write, draft or outline submitted content, with rare exception made for pieces that engage with the tool in an intentional, artistic, and transparent manner.',
        },
      ],
    },
    {
      id: 'real-guernica-magazine',
      publisher: 'Guernica Magazine',
      title: 'Guernica Magazine — General Submissions: Fiction',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['fiction'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: 2000, max: 7000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: { status: 'unknown' },
      rightsSummary:
        'Unknown for General Fiction on portal page (Poetry section specifies 90-day exclusive print/digital rights then non-exclusive online).',
      officialSubmissionUrl: 'https://guernicamagazine.submittable.com/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Open for General Fiction submissions via Submittable (2,000–7,000 words; no flash fiction). Simultaneous submissions accepted; previously unpublished only. Fee, AI policy, and General Fiction rights terms not stated.',
      evidence: [
        {
          sourceId: 'ev-guernica-status',
          sourceUrl: 'https://guernicamagazine.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'genres', 'wordCount'],
          verificationMethod: METHOD,
          excerpt:
            'Guernica is Open for Submissions! This form is for fiction submissions, which should be no fewer than 2,000 and no more than 7,000 words.',
        },
        {
          sourceId: 'ev-guernica-policies',
          sourceUrl: 'https://guernicamagazine.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'previouslyPublished'],
          verificationMethod: METHOD,
          excerpt:
            'Simultaneous submissions are accepted. Original Work: We consider only previously unpublished work.',
        },
      ],
    },
    // -----------------------------------------------------------------------
    // Poetry, Flash Fiction & Independent Literary Magazines (7 publications)
    // -----------------------------------------------------------------------
    {
      id: 'real-poetry-magazine',
      publisher: 'Poetry Foundation',
      title: 'Poetry Magazine — General Poetry Submissions',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['poetry'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'Only publishes human-written poetry and prose; no generative AI in editorial practice.',
        sourceUrl: 'https://poetry.submittable.com/submit/8825/poetry',
      },
      rightsSummary: 'Unknown — rights terms are not stated on this Submittable submission page.',
      officialSubmissionUrl: 'https://poetry.submittable.com/submit/8825/poetry',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Open outside annual June 15–September 15 closure (Submittable lists Jun 15, 2027 10:00 PM without explicit timezone). Submit 2–6 poems (up to 10 pages) via Submittable; pays $500/poem. Fee and rights terms not stated on this page.',
      evidence: [
        {
          sourceId: 'ev-poetry-status',
          sourceUrl: 'https://poetry.submittable.com/submit/8825/poetry',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'genres'],
          verificationMethod: METHOD,
          excerpt:
            'Ends on Tue, Jun 15, 2027 10:00 PM. We close for submissions annually from June 15 through September 15. Please follow the guidelines below to submit 2-6 poems (up to 10 pages total).',
        },
        {
          sourceId: 'ev-poetry-policies',
          sourceUrl: 'https://poetry.submittable.com/submit/8825/poetry',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'previouslyPublished', 'aiPolicy'],
          verificationMethod: METHOD,
          excerpt:
            'Poetry is open to simultaneous submissions. We consider only previously unpublished work. Please note that we only publish human-written poetry and prose.',
        },
      ],
    },
    {
      id: 'real-rattle',
      publisher: 'Rattle Foundation',
      title: 'Rattle — Regular Poetry Submissions',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['poetry'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Does not accept work that includes machine-generated text.',
        sourceUrl: 'https://rattle.com/page/submissions/',
      },
      rightsSummary:
        'First Rights plus non-exclusive electronic archive rights; all other rights revert to authors upon publication.',
      officialSubmissionUrl: 'https://rattle.com/page/submissions/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Open year-round and always free via Submittable (up to four poems of any length, anonymous file). Simultaneous submissions encouraged; previously published policy is conditional (allows self-published blogs/social media, not books/magazines).',
      evidence: [
        {
          sourceId: 'ev-rattle-open',
          sourceUrl: 'https://rattle.com/page/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'genres', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'Submissions are open year-round, always welcomed, and always free. Send up to four poems (or pages of short poems) at a time.',
        },
        {
          sourceId: 'ev-rattle-policies',
          sourceUrl: 'https://rattle.com/page/submissions/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'aiPolicy', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'Simultaneous submissions are encouraged. Rattle does not accept work that includes machine-generated text. All rights revert to the authors upon publication. we require First Rights.',
        },
      ],
    },
    {
      id: 'real-smokelong-quarterly',
      publisher: 'SmokeLong Quarterly',
      title: 'SmokeLong Quarterly — Flash Narratives',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['flash', 'fiction'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 1000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'Rejects narratives created, translated, or stylistically modified with AI (basic grammar tools allowed).',
        sourceUrl: 'https://www.smokelong.com/guidelines/',
      },
      rightsSummary:
        'Exclusive electronic rights for 6 months, indefinite non-exclusive archive rights, and non-exclusive print rights.',
      officialSubmissionUrl: 'https://www.smokelong.com/guidelines/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'March Issue reading window is Nov 16–Feb 15 (timezone not stated). Publishes flash narratives up to 1,000 words submitted anonymously; has free windows followed by an unstated small fee (fee preserved as unknown).',
      evidence: [
        {
          sourceId: 'ev-smokelong-window',
          sourceUrl: 'https://www.smokelong.com/guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'genres', 'wordCount'],
          verificationMethod: METHOD,
          excerpt:
            'March Issue: November 16-February 15. SmokeLong publishes flash narratives up to 1000 words.',
        },
        {
          sourceId: 'ev-smokelong-policies',
          sourceUrl: 'https://www.smokelong.com/guidelines/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'aiPolicy', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'We consider simultaneous submissions. We are not interested in reading narratives created with the aid of AI. we require exclusive electronic rights to it for 6 months and non-exclusive rights indefinitely.',
        },
      ],
    },
    {
      id: 'real-flash-fiction-online',
      publisher: 'Flash Fiction Online',
      title: 'Flash Fiction Online — General Submissions',
      opportunityType: 'magazine',
      status: 'closed',
      genres: ['flash', 'fiction'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'unknown',
      previouslyPublished: { kind: 'known', value: true },
      aiPolicy: {
        status: 'disallowed',
        summary: 'Does not consider submissions generated or polished by LLMs / AI.',
        sourceUrl: 'https://ffo.submittable.com/',
      },
      rightsSummary:
        'Unknown — portal links to external MOUs for original ($100) and reprint ($36) stories without printing full terms on page.',
      officialSubmissionUrl: 'https://ffo.submittable.com/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Closed for general submissions as of Dec 3, 2026; plans to reopen Jan 1, 2027. Accepts both original flash ($100) and reprints ($36); word count, fee, and simultaneous submission policy not listed on closed portal.',
      evidence: [
        {
          sourceId: 'ev-ffo-status',
          sourceUrl: 'https://ffo.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'previouslyPublished'],
          verificationMethod: METHOD,
          excerpt:
            'Update 12/03/2026: We are CLOSED for general submissions. We plan to reopen for general submissions on January 1, 2027. Our 2026 rate is $100 for each original story. $36 for reprints.',
        },
        {
          sourceId: 'ev-ffo-ai',
          sourceUrl: 'https://ffo.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['aiPolicy'],
          verificationMethod: METHOD,
          excerpt: 'AI POLICY: We do NOT consider submissions generated or polished by LLMs / AI.',
        },
      ],
    },
    {
      id: 'real-brevity-magazine',
      publisher: 'Brevity: A Journal of Concise Literary Nonfiction',
      title: 'Brevity — Brief Nonfiction (750 Words or Less)',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['nonfiction', 'flash'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 750 },
      fee: { kind: 'known', amount: 3, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'Does not accept AI-generated or LLM-assisted writing at any stage of the writing process.',
        sourceUrl: 'https://brevity.submittable.com/',
      },
      rightsSummary:
        'First serial rights plus possible future anthology publication; all subsequent rights revert immediately to the author.',
      officialSubmissionUrl: 'https://brevity.submittable.com/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Open September through April (exact closing day/timezone unstated). Flash nonfiction <=750 words via Submittable ($3.00 fee); simultaneous submissions allowed; pays $45 honorarium.',
      evidence: [
        {
          sourceId: 'ev-brevity-open',
          sourceUrl: 'https://brevity.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'genres', 'wordCount', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'Our "Brief Nonfiction" category is open to submissions from September - April. crisp, concise essays of 750 words or fewer. Brief Nonfiction (750 Words or Less) $3.00',
        },
        {
          sourceId: 'ev-brevity-policies',
          sourceUrl: 'https://brevity.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'aiPolicy', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'Simultaneous submissions are fine. Brevity does not accept submissions of AI-generated work. Upon acceptance, we ask for first serial rights; all subsequent rights revert immediately to the author.',
        },
      ],
    },
    {
      id: 'real-palette-poetry',
      publisher: 'Palette Poetry',
      title: 'Palette Poetry — Featured Poetry',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['poetry'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary:
          'Does not consider or review AI-generated work; submissions utilizing AI tools are automatically declined.',
        sourceUrl: 'https://www.palettepoetry.com/submit/',
      },
      rightsSummary:
        'First publication rights for three months after publication, after which rights revert to the author.',
      officialSubmissionUrl: 'https://www.palettepoetry.com/submit/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Always open and always free for Featured Poetry via Submittable (up to 5 poems, max 10 pages total, anonymous packet). Pays $50/poem (up to $150); unpublished work only; simultaneous submissions accepted.',
      evidence: [
        {
          sourceId: 'ev-palette-open',
          sourceUrl: 'https://www.palettepoetry.com/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'genres', 'languages', 'fee'],
          verificationMethod: METHOD,
          excerpt:
            'Featured Poetry submissions are: Always free. Always open. Send up to 5 poems that total no more than 10 pages. Submissions are open internationally, to any poet writing in English.',
        },
        {
          sourceId: 'ev-palette-policies',
          sourceUrl: 'https://www.palettepoetry.com/submit/',
          sourceType: 'official_guidelines',
          retrievedAt: VERIFIED_AT,
          claimFields: [
            'simultaneousSubmissions',
            'previouslyPublished',
            'aiPolicy',
            'rightsSummary',
          ],
          verificationMethod: METHOD,
          excerpt:
            'We accept simultaneous submissions. We only accept unpublished work. Palette Poetry does not consider or review AI-generated work. holds first publication rights for three months after publication.',
        },
      ],
    },
    {
      id: 'real-waxwing-literary-journal',
      publisher: 'Waxwing',
      title: 'Waxwing Literary Journal — December Special Folio (Text + Textile)',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['fiction', 'nonfiction', 'poetry', 'translation', 'flash'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 5000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: { status: 'unknown' },
      rightsSummary:
        'First serial rights; all rights revert to the author upon publication (preserved in online archives).',
      officialSubmissionUrl: 'https://waxwing.submittable.com/',
      lastVerifiedAt: VERIFIED_AT,
      verificationStatus: 'needs_review',
      submissionRequirementsSummary:
        'Open in December for Special Folio: Text + Textile (Submittable lists Dec 31, 2026 9:00 PM without timezone, 300-submission monthly cap). Typically under 5,000 words. Fee and AI policy unstated; contributor cooldown has internal 1-year vs 2-year conflict.',
      evidence: [
        {
          sourceId: 'ev-waxwing-open',
          sourceUrl: 'https://waxwing.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['status', 'wordCount'],
          verificationMethod: METHOD,
          excerpt:
            'Waxwing is open for the month of December for work on the intersection of text and textile. Ends on Thu, Dec 31, 2026 9:00 PM. we typically publish work under 5,000 words.',
        },
        {
          sourceId: 'ev-waxwing-policies',
          sourceUrl: 'https://waxwing.submittable.com/',
          sourceType: 'official_submission_page',
          retrievedAt: VERIFIED_AT,
          claimFields: ['simultaneousSubmissions', 'previouslyPublished', 'rightsSummary'],
          verificationMethod: METHOD,
          excerpt:
            'Simultaneous submissions are acceptable and encouraged. Unsolicited previously published material will not be considered. Upon acceptance, Waxwing requests first serial rights. All rights revert back to the author upon publication.',
        },
      ],
    },
  ],
};

let cachedRealCatalog: ValidationResult<OpportunityCatalog> | null = null;

/**
 * Load and validate the curated real-publisher catalog through the strict
 * domain validation boundary.
 */
export function loadRealCatalog(): ValidationResult<OpportunityCatalog> {
  if (cachedRealCatalog === null) {
    cachedRealCatalog = validateCatalog(REAL_CATALOG_RAW);
  }
  return cachedRealCatalog;
}

/**
 * Build deterministic eligibility evidence for a real publisher opportunity
 * strictly from its verified `opportunity.evidence` excerpts.
 *
 * Critical guarantees:
 * - Never fabricates evidence for fields that have no supporting `claimFields`
 *   entry or excerpt.
 * - Preserves `stale` (e.g. outdated 2023 guidelines) and `disputed` (e.g.
 *   conflicting official word counts on Electric Literature) verbatim so the
 *   deterministic engine returns conservative `unknown` rather than false certainty.
 */
export interface RealCatalogVerificationCounts {
  readonly total: number;
  readonly verified: number;
  readonly needsReview: number;
  readonly stale: number;
  readonly disputed: number;
}

/**
 * Count curated real publisher records by their explicit verification status.
 */
export function summarizeVerificationCounts(
  opportunities: readonly Opportunity[],
): RealCatalogVerificationCounts {
  let verified = 0;
  let needsReview = 0;
  let stale = 0;
  let disputed = 0;
  for (const opp of opportunities) {
    if (opp.verificationStatus === 'verified') verified += 1;
    else if (opp.verificationStatus === 'needs_review') needsReview += 1;
    else if (opp.verificationStatus === 'stale') stale += 1;
    else if (opp.verificationStatus === 'disputed') disputed += 1;
  }
  return {
    total: opportunities.length,
    verified,
    needsReview,
    stale,
    disputed,
  };
}

export interface NormalizedRightsEvidenceValue {
  readonly summary: string;
  readonly unavailableRights: readonly string[];
}

/**
 * Derive structured rights evidence strictly from an explicit verbatim rights
 * grant in the official excerpt.
 *
 * Returns `undefined` when the excerpt does not explicitly state concrete
 * unavailable rights (so the eligibility engine fails closed to `unknown`
 * instead of fabricating `unavailableRights: []` or passing a raw string).
 */
export function normalizeRealRightsValue(
  opportunity: Opportunity,
  excerpt: string,
): NormalizedRightsEvidenceValue | undefined {
  const lower = excerpt.toLowerCase();
  const rights = new Set<string>();

  if (lower.includes('first north american serial rights')) {
    rights.add('first-north-american-serial');
    rights.add('first-serial');
  }
  if (lower.includes('first worldwide serial rights')) {
    rights.add('first-worldwide-serial');
    rights.add('first-serial');
  }
  if (
    lower.includes('first english-language serial rights') ||
    lower.includes('first english serial rights') ||
    lower.includes('exclusive first english-language publication rights')
  ) {
    rights.add('first-english-serial');
    rights.add('first-serial');
    rights.add('exclusive-first-serial');
  }
  if (
    rights.size === 0 &&
    (lower.includes('first serial rights') || lower.includes('first rights'))
  ) {
    rights.add('first-serial');
  }
  if (lower.includes('first publication rights')) {
    rights.add('first-publication');
    rights.add('first-serial');
  }
  if (lower.includes('exclusive electronic rights')) {
    rights.add('exclusive-electronic');
  }
  if (lower.includes('non-exclusive rights indefinitely')) {
    rights.add('non-exclusive-archive');
  }
  if (lower.includes('one-time print and online publishing rights')) {
    rights.add('one-time-print-and-online');
  }

  if (rights.size === 0) return undefined;
  return {
    summary: opportunity.rightsSummary,
    unavailableRights: [...rights],
  };
}

/**
 * Build deterministic eligibility evidence for a real publisher opportunity
 * strictly from its verified `opportunity.evidence` excerpts.
 *
 * Critical guarantees:
 * - Never fabricates evidence for fields that have no supporting `claimFields`
 *   entry or excerpt.
 * - Fails closed on `needs_review` and `stale` records by propagating their
 *   explicit verification status rather than silently promoting them to
 *   `verified`.
 * - Preserves `disputed` claims (e.g. conflicting official word counts on
 *   Electric Literature) while keeping independently verified unrelated claims
 *   usable.
 * - Emits structured `{ summary, unavailableRights }` for `rights` only when
 *   the verbatim excerpt explicitly states concrete unavailable rights.
 */
export function buildRealEligibilityEvidence(
  opportunity: Opportunity,
): readonly EligibilityEvidence[] {
  const out: EligibilityEvidence[] = [];
  const fieldValues: Readonly<Record<string, unknown>> = {
    genres: opportunity.genres,
    languages: opportunity.languages,
    status: opportunity.status,
    deadline: opportunity.deadline,
    wordCount: opportunity.wordCount,
    fee: opportunity.fee,
    simultaneousSubmissions: opportunity.simultaneousSubmissions,
    previouslyPublished: opportunity.previouslyPublished,
    aiPolicy: opportunity.aiPolicy,
    rightsSummary: opportunity.rightsSummary,
  };

  for (const source of opportunity.evidence) {
    if (source.excerpt === undefined || source.excerpt.trim() === '') continue;
    const verifiedAt = source.publishedOrUpdatedAt ?? source.retrievedAt;
    const isElectricLitWordCount =
      opportunity.id === 'real-electric-literature' && source.claimFields.includes('wordCount');

    for (const rawField of source.claimFields) {
      if (!(rawField in fieldValues)) continue;
      const field = rawField === 'rightsSummary' ? 'rights' : rawField;
      let value: unknown = fieldValues[rawField];
      let verificationStatus: EligibilityEvidence['verificationStatus'] = 'verified';

      if (opportunity.verificationStatus === 'stale') {
        verificationStatus = 'stale';
      } else if (opportunity.verificationStatus === 'needs_review') {
        verificationStatus = 'needs_review';
      } else if (isElectricLitWordCount && field === 'wordCount') {
        verificationStatus = 'disputed';
        value =
          source.sourceId === 'ev-el-wc-b'
            ? { kind: 'known', min: 2000, max: 8000 }
            : { kind: 'known', min: 2000, max: 10000 };
      } else if (
        opportunity.verificationStatus === 'disputed' &&
        opportunity.id !== 'real-electric-literature'
      ) {
        verificationStatus = 'disputed';
      }

      if (field === 'rights') {
        const normalizedRights = normalizeRealRightsValue(opportunity, source.excerpt);
        if (normalizedRights === undefined || normalizedRights.unavailableRights.length === 0) {
          continue;
        }
        value = normalizedRights;
      }

      out.push({
        field,
        value,
        sourceUrl: source.sourceUrl,
        excerpt: source.excerpt,
        verifiedAt,
        sourceType: source.sourceType,
        verificationStatus,
      });
    }
  }
  return out;
}

/**
 * Derive validated scheduler evidence from a real publisher's eligibility
 * evidence. Strictly maps only present scheduling fields (`status`, `deadline`,
 * `fee`, `simultaneousSubmissions`) and NEVER invents `responseTimeDays`.
 */
export function buildRealSchedulerEvidence(
  opportunity: Opportunity,
  eligibilityEvidence: readonly EligibilityEvidence[],
): readonly SchedulerEvidence[] {
  const out: SchedulerEvidence[] = [];
  for (const item of eligibilityEvidence) {
    if (
      item.field === 'status' ||
      item.field === 'deadline' ||
      item.field === 'fee' ||
      item.field === 'simultaneousSubmissions'
    ) {
      out.push({
        opportunityId: opportunity.id,
        field: item.field,
        value: item.value,
        sourceUrl: item.sourceUrl,
        excerpt: item.excerpt,
        verifiedAt: item.verifiedAt,
        sourceType: item.sourceType,
        status: item.verificationStatus,
      });
    }
  }
  return out;
}

/**
 * Build checkable entries for every validated real publisher opportunity so the
 * eligibility panel, scheduler panel, and registered runtime actions share one
 * canonical evidence-grounded source of truth.
 */
export function buildRealCheckableEntries(
  opportunities: readonly Opportunity[],
): readonly RealCheckableEntry[] {
  return opportunities.map((opportunity) => {
    const eligibilityEvidence = buildRealEligibilityEvidence(opportunity);
    const schedulerEvidence = buildRealSchedulerEvidence(opportunity, eligibilityEvidence);
    return {
      sourceKind: 'real_publisher',
      opportunity,
      eligibilityEvidence,
      schedulerEvidence,
    };
  });
}
