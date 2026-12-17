/**
 * Synthetic demo data for the first WaveHunter slice.
 *
 * IMPORTANT: every record below is fictional demo content. Publisher names,
 * deadlines, fees, rights summaries, and AI policies are invented for
 * demonstration only and must never be presented as verified live listings.
 *
 * - Source URLs use the reserved `.invalid` TLD (RFC 2606) so they can never
 *   resolve to a real site.
 * - The catalog is loaded through `validateCatalog`, treating this raw data as
 *   untrusted input, so malformed records are rejected at the boundary.
 *
 * Real opportunities will be added only after locating each publisher's
 * official guidelines page, preserving the source URL and verification time.
 */

import type { OpportunityCatalog } from '../domain/opportunity';
import type { ValidationResult } from '../domain/validation';
import { validateCatalog } from '../domain/validation';

/**
 * Raw, untyped demo catalog. This is intentionally kept as plain data so it is
 * validated through the same boundary as any externally sourced catalog.
 */
const DEMO_CATALOG_RAW: unknown = {
  provenance: {
    kind: 'synthetic_demo',
    note:
      'Synthetic demo data. All publishers, deadlines, fees, and policies are fictional and unverified. Not for real submission use.',
  },
  opportunities: [
    {
      id: 'demo-001',
      publisher: 'Marrow Point Review',
      title: 'Marrow Point Review — Winter Fiction Issue',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['fiction', 'literary'],
      languages: ['en'],
      deadline: {
        kind: 'known',
        at: '2026-03-31T23:59:00Z',
        timezone: 'UTC',
      },
      wordCount: { kind: 'known', min: 1000, max: 7500 },
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'conditional',
        summary: 'AI assistance for research allowed; AI-authored work not accepted.',
        sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/marrow-point-review/guidelines',
      },
      rightsSummary:
        'Demo summary: first-serial rights for the issue; rights revert to the author after publication. Fictional terms.',
      officialSubmissionUrl: 'https://synthetic-demo.wave-hunter.invalid/marrow-point-review/submit',
      lastVerifiedAt: '2026-12-10T00:00:00Z',
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Demo: fiction up to 7,500 words, double-spaced, with a brief cover letter. Fictional requirements.',
      evidence: [
        {
          sourceId: 'ev-demo-001',
          sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/marrow-point-review/guidelines',
          sourceType: 'official_guidelines',
          retrievedAt: '2026-12-10T00:00:00Z',
          claimFields: ['deadline', 'wordCount', 'fee', 'aiPolicy', 'rightsSummary'],
          verificationMethod: 'Manual synthetic fixture authoring',
        },
      ],
    },
    {
      id: 'demo-002',
      publisher: 'Tidewater Poetry Journal',
      title: 'Tidewater Poetry Journal — Open Submissions',
      opportunityType: 'magazine',
      status: 'open',
      genres: ['poetry'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 120 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'conditional',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: { status: 'unknown' },
      rightsSummary:
        'Demo summary: rights terms not stated in the synthetic fixture and therefore recorded as unknown.',
      officialSubmissionUrl: 'https://synthetic-demo.wave-hunter.invalid/tidewater-poetry/submit',
      lastVerifiedAt: '2026-12-01T00:00:00Z',
      verificationStatus: 'needs_review',
      submissionRequirementsSummary:
        'Demo: up to six poems or 120 lines. Fee and AI policy not stated; shown as unknown.',
      evidence: [
        {
          sourceId: 'ev-demo-002',
          sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/tidewater-poetry/guidelines',
          sourceType: 'official_guidelines',
          retrievedAt: '2026-12-01T00:00:00Z',
          claimFields: ['wordCount'],
          verificationMethod: 'Manual synthetic fixture authoring',
        },
      ],
    },
    {
      id: 'demo-003',
      publisher: 'Northlight Writing Contest',
      title: 'Northlight Annual Short Fiction Contest',
      opportunityType: 'contest',
      status: 'open',
      genres: ['fiction'],
      languages: ['en'],
      deadline: {
        kind: 'known',
        at: '2026-06-15T23:59:00Z',
        timezone: 'America/Chicago',
      },
      wordCount: { kind: 'known', min: 1500, max: 8000 },
      fee: { kind: 'known', amount: 25, currency: 'USD' },
      simultaneousSubmissions: 'disallowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'disallowed',
        summary: 'AI-generated content is not permitted.',
        sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/northlight-contest/rules',
      },
      rightsSummary:
        'Demo summary: winning entry receives a fictional prize and one-time anthology rights. Fictional terms.',
      officialSubmissionUrl: 'https://synthetic-demo.wave-hunter.invalid/northlight-contest/submit',
      lastVerifiedAt: '2026-12-12T00:00:00Z',
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Demo: 1,500–8,000 word short story, $25 entry fee, no simultaneous submissions. Fictional contest.',
      evidence: [
        {
          sourceId: 'ev-demo-003',
          sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/northlight-contest/rules',
          sourceType: 'official_guidelines',
          retrievedAt: '2026-12-12T00:00:00Z',
          claimFields: ['deadline', 'wordCount', 'fee', 'aiPolicy', 'simultaneousSubmissions'],
          verificationMethod: 'Manual synthetic fixture authoring',
        },
      ],
    },
    {
      id: 'demo-004',
      publisher: 'Harlow Anthology',
      title: 'Harlow Anthology — Annual Collection',
      opportunityType: 'anthology',
      status: 'closed',
      genres: ['fiction', 'nonfiction'],
      languages: ['en'],
      deadline: {
        kind: 'known',
        at: '2026-09-30T23:59:00Z',
        timezone: 'Europe/London',
      },
      wordCount: { kind: 'known', min: 2000, max: 10000 },
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: true },
      aiPolicy: {
        status: 'allowed',
        summary: 'AI-assisted drafts permitted with disclosure.',
        sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/harlow-anthology/guidelines',
      },
      rightsSummary:
        'Demo summary: anthology anthology rights for one year, then reverts. Fictional terms.',
      officialSubmissionUrl: 'https://synthetic-demo.wave-hunter.invalid/harlow-anthology/submit',
      lastVerifiedAt: '2026-11-20T00:00:00Z',
      verificationStatus: 'stale',
      submissionRequirementsSummary:
        'Demo: previously published work welcome; 2,000–10,000 words. Deadline has passed. Fictional anthology.',
      evidence: [
        {
          sourceId: 'ev-demo-004',
          sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/harlow-anthology/guidelines',
          sourceType: 'official_guidelines',
          retrievedAt: '2026-11-20T00:00:00Z',
          claimFields: ['deadline', 'wordCount', 'fee', 'aiPolicy', 'rightsSummary'],
          verificationMethod: 'Manual synthetic fixture authoring',
        },
      ],
    },
    {
      id: 'demo-005',
      publisher: 'Beacon Press Collective',
      title: 'Beacon Press Collective — Manuscript Submissions',
      opportunityType: 'publisher',
      status: 'open',
      genres: ['literary', 'fiction'],
      languages: ['en'],
      deadline: {
        kind: 'known',
        at: '2026-05-01T23:59:00Z',
        timezone: 'America/New_York',
      },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'known', value: false },
      aiPolicy: {
        status: 'allowed',
        summary: 'AI use permitted with author disclosure.',
        sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/beacon-press/guidelines',
      },
      rightsSummary:
        'Demo summary: standard book rights negotiation; specific terms not stated and shown as unknown.',
      officialSubmissionUrl: 'https://synthetic-demo.wave-hunter.invalid/beacon-press/submit',
      lastVerifiedAt: '2026-12-05T00:00:00Z',
      verificationStatus: 'verified',
      submissionRequirementsSummary:
        'Demo: full manuscript submissions. Word-count limits and fees not stated; shown as unknown.',
      evidence: [
        {
          sourceId: 'ev-demo-005',
          sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/beacon-press/guidelines',
          sourceType: 'official_submission_page',
          retrievedAt: '2026-12-05T00:00:00Z',
          claimFields: ['aiPolicy', 'deadline'],
          verificationMethod: 'Manual synthetic fixture authoring',
        },
      ],
    },
    {
      id: 'demo-006',
      publisher: 'Kestrel Flash',
      title: 'Kestrel Flash — Micro Fiction Window',
      opportunityType: 'magazine',
      status: 'paused',
      genres: ['flash', 'fiction'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'known', min: null, max: 1000 },
      fee: { kind: 'known', amount: 3, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: {
        status: 'conditional',
        summary: 'AI assistance allowed for editing; submissions must be author-original.',
        sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/kestrel-flash/guidelines',
      },
      rightsSummary:
        'Demo summary: one-time flash-fiction publication rights. Fictional terms.',
      officialSubmissionUrl: 'https://synthetic-demo.wave-hunter.invalid/kestrel-flash/submit',
      lastVerifiedAt: '2026-11-15T00:00:00Z',
      verificationStatus: 'stale',
      submissionRequirementsSummary:
        'Demo: flash fiction up to 1,000 words, $3 fee. Currently paused; deadline unknown. Fictional magazine.',
      evidence: [
        {
          sourceId: 'ev-demo-006',
          sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/kestrel-flash/guidelines',
          sourceType: 'official_guidelines',
          retrievedAt: '2026-11-15T00:00:00Z',
          claimFields: ['wordCount', 'fee', 'aiPolicy', 'status'],
          verificationMethod: 'Manual synthetic fixture authoring',
        },
      ],
    },
    {
      id: 'demo-007',
      publisher: 'Saltgrass Translation Prize',
      title: 'Saltgrass Translation Prize',
      opportunityType: 'contest',
      status: 'open',
      genres: ['translation'],
      languages: ['en', 'es'],
      deadline: {
        kind: 'known',
        at: '2026-07-31T23:59:00Z',
        timezone: 'America/Los_Angeles',
      },
      wordCount: { kind: 'known', min: 1000, max: 6000 },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'conditional',
      previouslyPublished: { kind: 'known', value: true },
      aiPolicy: { status: 'unknown' },
      rightsSummary:
        'Demo summary: prize publication rights for the winning translation. Fictional terms.',
      officialSubmissionUrl: 'https://synthetic-demo.wave-hunter.invalid/saltgrass-prize/submit',
      lastVerifiedAt: '2026-12-08T00:00:00Z',
      verificationStatus: 'needs_review',
      submissionRequirementsSummary:
        'Demo: translated literary work, 1,000–6,000 words. Fee and AI policy not stated; shown as unknown. Fictional prize.',
      evidence: [
        {
          sourceId: 'ev-demo-007',
          sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/saltgrass-prize/guidelines',
          sourceType: 'official_guidelines',
          retrievedAt: '2026-12-08T00:00:00Z',
          claimFields: ['deadline', 'wordCount', 'languages'],
          verificationMethod: 'Manual synthetic fixture authoring',
        },
      ],
    },
    {
      id: 'demo-008',
      publisher: 'Quill and Sheet',
      title: 'Quill and Sheet — Speculative Feature',
      opportunityType: 'magazine',
      status: 'unknown',
      genres: ['speculative', 'literary'],
      languages: ['en'],
      deadline: { kind: 'unknown' },
      wordCount: { kind: 'unknown' },
      fee: { kind: 'unknown' },
      simultaneousSubmissions: 'unknown',
      previouslyPublished: { kind: 'unknown' },
      aiPolicy: { status: 'unknown' },
      rightsSummary:
        'Demo summary: no rights terms recorded; everything about this record is unknown and must not be assumed.',
      officialSubmissionUrl: 'https://synthetic-demo.wave-hunter.invalid/quill-and-sheet/submit',
      lastVerifiedAt: '2026-09-01T00:00:00Z',
      verificationStatus: 'disputed',
      submissionRequirementsSummary:
        'Demo: status and most fields unknown; verification disputed. Shown only to demonstrate unknown-state handling.',
      evidence: [
        {
          sourceId: 'ev-demo-008',
          sourceUrl: 'https://synthetic-demo.wave-hunter.invalid/quill-and-sheet/guidelines',
          sourceType: 'secondary_reference',
          retrievedAt: '2026-09-01T00:00:00Z',
          claimFields: [],
          verificationMethod: 'Unverified secondary reference',
        },
      ],
    },
  ],
};

/**
 * Load and validate the demo catalog. The raw data is treated as untrusted
 * input; the result is a discriminated validation outcome so callers can
 * distinguish a valid catalog from a malformed one.
 */
export function loadDemoCatalog(): ValidationResult<OpportunityCatalog> {
  return validateCatalog(DEMO_CATALOG_RAW);
}
