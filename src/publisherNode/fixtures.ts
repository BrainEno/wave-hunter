/**
 * Clearly fictional demo publisher-node definitions.
 *
 * Every publication, URL, rule, excerpt, and date below is synthetic test data
 * using RFC 2606 `.invalid` domains so it can never resolve to a real site.
 * Each definition exercises a distinct eligibility and scheduling path:
 *   1. Lantern Grove Literary Journal — open fiction, free, simultaneous allowed,
 *      unknown AI/rights (matches the existing interoperability fixture).
 *   2. Copper Harbor Poetry Review — open poetry, unknown fee & deadline,
 *      conditional simultaneous & AI policies (demonstrates `unknown` handling).
 *   3. Briarwood Speculative Quarterly — speculative/fiction, $15 USD fee,
 *      simultaneous disallowed, AI disallowed, rights restriction (demonstrates
 *      `fail`, budget limits, and sequential scheduling).
 */

import type { PublisherNodeConfig } from './types';

export interface FictionalNodePreset {
  readonly config: PublisherNodeConfig;
  readonly summary: string;
  readonly guidelines: unknown;
}

export const FICTIONAL_NODE_PRESETS: readonly FictionalNodePreset[] = [
  {
    config: {
      slug: 'lantern-grove',
      networkName: 'fictional_publisher',
      frontAgentName: 'fictional_publisher_agent',
      includeLinksFile: true,
      tags: ['fictional', 'synthetic-test-fixture', 'fiction'],
      sampleQueries: ['Return the structured fictional guidelines.'],
    },
    summary:
      'Open English fiction · Free · 500–5,000 words · Simultaneous allowed · AI & rights unknown',
    guidelines: {
      schemaVersion: 1,
      synthetic: true,
      publication: {
        name: 'Lantern Grove Literary Journal',
        fictional: true,
      },
      opportunity: {
        id: 'lantern-grove-fiction-demo',
        publisher: 'Lantern Grove Literary Journal (fictional demo)',
        title: 'Lantern Grove Fiction Window (synthetic test fixture)',
        opportunityType: 'magazine',
        status: 'open',
        genres: ['fiction'],
        languages: ['en'],
        deadline: { kind: 'known', at: '2027-12-31T23:59:59Z', timezone: 'UTC' },
        wordCount: { kind: 'known', min: 500, max: 5000 },
        fee: { kind: 'known', amount: 0, currency: 'USD' },
        simultaneousSubmissions: 'allowed',
        previouslyPublished: { kind: 'known', value: false },
        aiPolicy: { status: 'unknown' },
        rightsSummary: 'Synthetic fixture: rights terms are intentionally unknown.',
        officialSubmissionUrl: 'https://lantern-grove.invalid/submit',
        lastVerifiedAt: '2026-12-17T00:00:00.000Z',
        verificationStatus: 'verified',
        submissionRequirementsSummary:
          'Synthetic interoperability fixture only. Fiction, English, 500–5,000 words, no fee; other terms remain unknown.',
        evidence: [
          {
            sourceId: 'lantern-grove-fixture-1',
            sourceUrl: 'https://lantern-grove.invalid/guidelines',
            sourceType: 'official_guidelines',
            retrievedAt: '2026-12-17T00:00:00.000Z',
            claimFields: [
              'genres',
              'languages',
              'status',
              'deadline',
              'wordCount',
              'fee',
              'simultaneousSubmissions',
              'previouslyPublished',
              'aiPolicy',
              'rightsSummary',
            ],
            verificationMethod:
              'Synthetic fixture authored for browser interoperability tests; not a real publisher source.',
            excerpt:
              'SYNTHETIC TEST FIXTURE ONLY. Fiction submissions in English: 500–5,000 words, no fee, deadline 2027-12-31 UTC. Simultaneous submissions are allowed. This fictional publication does not exist; AI policy and rights are unspecified.',
          },
        ],
      },
      evidence: [
        {
          field: 'genres',
          value: ['fiction'],
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt:
            'SYNTHETIC TEST FIXTURE ONLY. Fiction submissions in English: 500–5,000 words, no fee, deadline 2027-12-31 UTC.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'languages',
          value: ['en'],
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt:
            'SYNTHETIC TEST FIXTURE ONLY. Fiction submissions in English: 500–5,000 words, no fee, deadline 2027-12-31 UTC.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'status',
          value: 'open',
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. The fictional submission window is open.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'deadline',
          value: { kind: 'known', at: '2027-12-31T23:59:59Z', timezone: 'UTC' },
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Fictional deadline: 2027-12-31 UTC.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'wordCount',
          value: { kind: 'known', min: 500, max: 5000 },
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Fiction submissions: 500–5,000 words.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'fee',
          value: { kind: 'known', amount: 0, currency: 'USD' },
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. There is no submission fee.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'simultaneousSubmissions',
          value: 'allowed',
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Simultaneous submissions are allowed.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'previouslyPublished',
          value: { kind: 'known', value: false },
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Previously published work is not accepted.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'aiPolicy',
          value: { status: 'unknown' },
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. No AI-use policy is specified.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'rights',
          value: 'Synthetic fixture: rights terms are intentionally unknown.',
          sourceUrl: 'https://lantern-grove.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Rights terms are not specified.',
          verifiedAt: '2026-12-17T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
      ],
    },
  },
  {
    config: {
      slug: 'copper-harbor',
      networkName: 'copper_harbor_poetry',
      frontAgentName: 'copper_harbor_agent',
      includeLinksFile: true,
      tags: ['fictional', 'synthetic-test-fixture', 'poetry'],
      policyNote: 'Fictional poetry publisher node; emits synthetic guidelines only.',
    },
    summary:
      'Open English poetry · Fee & deadline unknown · Conditional simultaneous & AI policies',
    guidelines: {
      schemaVersion: 1,
      synthetic: true,
      publication: {
        name: 'Copper Harbor Poetry Review',
        fictional: true,
      },
      opportunity: {
        id: 'copper-harbor-poetry-demo',
        publisher: 'Copper Harbor Poetry Review (fictional demo)',
        title: 'Copper Harbor Open Poetry Folio (synthetic test fixture)',
        opportunityType: 'magazine',
        status: 'open',
        genres: ['poetry'],
        languages: ['en'],
        deadline: { kind: 'unknown' },
        wordCount: { kind: 'known', min: null, max: 1200 },
        fee: { kind: 'unknown' },
        simultaneousSubmissions: 'conditional',
        previouslyPublished: { kind: 'unknown' },
        aiPolicy: {
          status: 'conditional',
          summary: 'Synthetic rule: translation/editing tools require disclosure.',
          sourceUrl: 'https://copper-harbor.invalid/guidelines',
        },
        rightsSummary: 'Synthetic fixture: rights terms are not specified in this node.',
        officialSubmissionUrl: 'https://copper-harbor.invalid/submit',
        lastVerifiedAt: '2026-12-18T00:00:00.000Z',
        verificationStatus: 'needs_review',
        submissionRequirementsSummary:
          'Synthetic interoperability fixture only. Poetry in English up to 1,200 words total; fee, deadline, and rights remain unknown.',
        evidence: [
          {
            sourceId: 'copper-harbor-fixture-1',
            sourceUrl: 'https://copper-harbor.invalid/guidelines',
            sourceType: 'official_guidelines',
            retrievedAt: '2026-12-18T00:00:00.000Z',
            claimFields: [
              'genres',
              'languages',
              'status',
              'wordCount',
              'simultaneousSubmissions',
              'aiPolicy',
            ],
            verificationMethod:
              'Synthetic fixture authored for publisher-node generator tests; not a real publisher source.',
            excerpt:
              'SYNTHETIC TEST FIXTURE ONLY. Poetry in English up to 1,200 words. Simultaneous submissions are conditional on immediate withdrawal notice. AI editing tools require author disclosure.',
          },
        ],
      },
      evidence: [
        {
          field: 'genres',
          value: ['poetry'],
          sourceUrl: 'https://copper-harbor.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. We read English-language poetry.',
          verifiedAt: '2026-12-18T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'languages',
          value: ['en'],
          sourceUrl: 'https://copper-harbor.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. We read English-language poetry.',
          verifiedAt: '2026-12-18T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'status',
          value: 'open',
          sourceUrl: 'https://copper-harbor.invalid/guidelines',
          excerpt:
            'SYNTHETIC TEST FIXTURE ONLY. Reading window is open with no published close date.',
          verifiedAt: '2026-12-18T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'wordCount',
          value: { kind: 'known', min: null, max: 1200 },
          sourceUrl: 'https://copper-harbor.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Send poems totaling no more than 1,200 words.',
          verifiedAt: '2026-12-18T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'simultaneousSubmissions',
          value: 'conditional',
          sourceUrl: 'https://copper-harbor.invalid/guidelines',
          excerpt:
            'SYNTHETIC TEST FIXTURE ONLY. Simultaneous submissions are conditional on immediate withdrawal notice.',
          verifiedAt: '2026-12-18T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'aiPolicy',
          value: {
            status: 'conditional',
            summary: 'Synthetic rule: translation/editing tools require disclosure.',
            sourceUrl: 'https://copper-harbor.invalid/guidelines',
          },
          sourceUrl: 'https://copper-harbor.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. AI editing tools require author disclosure.',
          verifiedAt: '2026-12-18T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
      ],
    },
  },
  {
    config: {
      slug: 'briarwood',
      networkName: 'briarwood_speculative',
      frontAgentName: 'briarwood_agent',
      includeLinksFile: true,
      tags: ['fictional', 'synthetic-test-fixture', 'speculative', 'contest'],
      policyNote:
        'Fictional speculative-fiction node; publishes strict rules for fail-path testing.',
    },
    summary:
      'Open speculative/fiction · $15 USD fee · 1,000–6,000 words · Simultaneous & AI disallowed',
    guidelines: {
      schemaVersion: 1,
      synthetic: true,
      publication: {
        name: 'Briarwood Speculative Quarterly',
        fictional: true,
      },
      opportunity: {
        id: 'briarwood-speculative-demo',
        publisher: 'Briarwood Speculative Quarterly (fictional demo)',
        title: 'Briarwood Annual Speculative Issue (synthetic test fixture)',
        opportunityType: 'contest',
        status: 'open',
        genres: ['speculative', 'fiction'],
        languages: ['en'],
        deadline: { kind: 'known', at: '2027-06-30T23:59:59Z', timezone: 'America/New_York' },
        wordCount: { kind: 'known', min: 1000, max: 6000 },
        fee: { kind: 'known', amount: 15, currency: 'USD' },
        simultaneousSubmissions: 'disallowed',
        previouslyPublished: { kind: 'known', value: false },
        aiPolicy: {
          status: 'disallowed',
          summary: 'Synthetic rule: AI-generated prose is not accepted.',
          sourceUrl: 'https://briarwood.invalid/guidelines',
        },
        rightsSummary:
          'Synthetic fixture: requests exclusive first-serial print and digital rights.',
        officialSubmissionUrl: 'https://briarwood.invalid/submit',
        lastVerifiedAt: '2026-12-19T00:00:00.000Z',
        verificationStatus: 'verified',
        submissionRequirementsSummary:
          'Synthetic interoperability fixture only. Speculative or literary fiction in English, 1,000–6,000 words, $15 USD fee, no simultaneous submissions, no AI-generated text.',
        evidence: [
          {
            sourceId: 'briarwood-fixture-1',
            sourceUrl: 'https://briarwood.invalid/guidelines',
            sourceType: 'official_guidelines',
            retrievedAt: '2026-12-19T00:00:00.000Z',
            claimFields: [
              'genres',
              'languages',
              'status',
              'deadline',
              'wordCount',
              'fee',
              'simultaneousSubmissions',
              'previouslyPublished',
              'aiPolicy',
              'rightsSummary',
            ],
            verificationMethod:
              'Synthetic fixture authored for publisher-node generator tests; not a real publisher source.',
            excerpt:
              'SYNTHETIC TEST FIXTURE ONLY. Speculative and fiction stories in English, 1,000–6,000 words, $15 USD fee, deadline 2027-06-30 ET. No simultaneous submissions. No AI-generated prose. Exclusive first-serial rights.',
          },
        ],
      },
      evidence: [
        {
          field: 'genres',
          value: ['speculative', 'fiction'],
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Accepting speculative and general fiction.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'languages',
          value: ['en'],
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Submissions must be written in English.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'status',
          value: 'open',
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Submissions are open for the 2027 issue.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'deadline',
          value: { kind: 'known', at: '2027-06-30T23:59:59Z', timezone: 'America/New_York' },
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Closing date: 2027-06-30 (America/New_York).',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'wordCount',
          value: { kind: 'known', min: 1000, max: 6000 },
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Word length: 1,000 to 6,000 words.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'fee',
          value: { kind: 'known', amount: 15, currency: 'USD' },
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Entry fee is $15 USD per story.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'simultaneousSubmissions',
          value: 'disallowed',
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Simultaneous submissions are not accepted.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'previouslyPublished',
          value: { kind: 'known', value: false },
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. Unpublished stories only.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'aiPolicy',
          value: {
            status: 'disallowed',
            summary: 'Synthetic rule: AI-generated prose is not accepted.',
            sourceUrl: 'https://briarwood.invalid/guidelines',
          },
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt: 'SYNTHETIC TEST FIXTURE ONLY. AI-generated prose is not accepted.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
        {
          field: 'rights',
          value: {
            summary: 'Synthetic fixture: requests exclusive first-serial print and digital rights.',
            unavailableRights: ['exclusive-first-serial', 'worldwide-exclusive'],
          },
          sourceUrl: 'https://briarwood.invalid/guidelines',
          excerpt:
            'SYNTHETIC TEST FIXTURE ONLY. Exclusive first-serial print and digital rights required.',
          verifiedAt: '2026-12-19T00:00:00.000Z',
          sourceType: 'official_guidelines',
          verificationStatus: 'verified',
        },
      ],
    },
  },
];

export function findFictionalNodePreset(slug: string): FictionalNodePreset | undefined {
  return FICTIONAL_NODE_PRESETS.find((preset) => preset.config.slug === slug);
}
