import { describe, expect, it } from 'vitest';
import { buildDemoCheckableEntries } from '../data/demoEvidence';
import { loadRealCatalog } from '../data/realCatalog';
import type { Opportunity } from '../domain/opportunity';
import type { FederatedOpportunityRecord } from '../federation/types';
import type { TrackerState } from '../tracker/types';
import {
  assessOpportunityFee,
  buildSubmissionCampaign,
  formatCampaignFeeLabel,
  type CampaignWorkProfile,
} from './campaignPlanner';
import { buildSubmissionPacket, detectBlindReviewRules } from './packetBuilder';
import { buildNodeStudioSourceGroups, mergeCampaignCandidateSources } from './sourceMerge';
import { buildWave1TrackerSync } from './trackerSync';

const SAMPLE_WORK: CampaignWorkProfile = {
  workId: 'work-salt-clock',
  title: 'The Salt Clock',
  genre: 'fiction',
  wordCount: 3500,
  simultaneousAllowed: true,
  previouslyPublished: false,
  aiDisclosure: 'none',
  authorName: 'Doro Lin',
  authorBio: 'Doro Lin is a bilingual fiction writer based in Taipei.',
};

function makeOpportunity(overrides: Partial<Opportunity> & { id: string }): Opportunity {
  return {
    id: overrides.id,
    title: overrides.title ?? `Call for ${overrides.id}`,
    publisher: overrides.publisher ?? `Publisher ${overrides.id}`,
    opportunityType: overrides.opportunityType ?? 'magazine',
    status: overrides.status ?? 'open',
    genres: overrides.genres ?? ['fiction'],
    languages: overrides.languages ?? ['en'],
    deadline: overrides.deadline ?? {
      kind: 'known',
      at: '2027-06-01T00:00:00Z',
      timezone: 'UTC',
    },
    wordCount: overrides.wordCount ?? { kind: 'known', min: 1000, max: 6000 },
    fee: overrides.fee ?? { kind: 'known', amount: 0, currency: 'USD' },
    simultaneousSubmissions: overrides.simultaneousSubmissions ?? 'allowed',
    previouslyPublished: overrides.previouslyPublished ?? { kind: 'known', value: false },
    aiPolicy: overrides.aiPolicy ?? { status: 'disallowed', summary: 'Human-authored work only.' },
    rightsSummary: overrides.rightsSummary ?? 'First North American Serial Rights.',
    submissionRequirementsSummary:
      overrides.submissionRequirementsSummary ?? 'Submit .docx in standard manuscript format.',
    officialSubmissionUrl: overrides.officialSubmissionUrl ?? `https://${overrides.id}.example.org`,
    lastVerifiedAt: overrides.lastVerifiedAt ?? '2026-12-01T00:00:00Z',
    verificationStatus: overrides.verificationStatus ?? 'verified',
    evidence: overrides.evidence ?? [
      {
        sourceId: `src-${overrides.id}`,
        sourceType: 'official_guidelines',
        sourceUrl: `https://${overrides.id}.example.org/guidelines`,
        retrievedAt: '2026-12-01T00:00:00Z',
        verificationMethod: 'manual_review',
        claimFields: ['fee', 'deadline'],
        excerpt: 'Open for fiction up to 6,000 words.',
      },
    ],
  };
}

describe('P0.1 — Submission Fee & Budget Integrity', () => {
  it('distinguishes free, confirmed USD, non-USD, and unknown fees and never sums non-USD or unknown as $0 USD', () => {
    const freeOpp = makeOpportunity({
      id: 'opp-free',
      fee: { kind: 'known', amount: 0, currency: 'USD' },
    });
    const usdPaidOpp = makeOpportunity({
      id: 'opp-usd-paid',
      fee: { kind: 'known', amount: 3.5, currency: 'USD' },
    });
    const gbpPaidOpp = makeOpportunity({
      id: 'opp-gbp-paid',
      fee: { kind: 'known', amount: 5, currency: 'GBP' },
    });
    const eurPaidOpp = makeOpportunity({
      id: 'opp-eur-paid',
      fee: { kind: 'known', amount: 8, currency: 'EUR' },
    });
    const unknownFeeOpp = makeOpportunity({
      id: 'opp-unknown-fee',
      fee: { kind: 'unknown' },
    });

    expect(assessOpportunityFee(freeOpp)).toEqual({ kind: 'free', usdAmount: 0 });
    expect(assessOpportunityFee(usdPaidOpp)).toEqual({
      kind: 'paid_usd',
      amount: 3.5,
      currency: 'USD',
      usdAmount: 3.5,
    });
    expect(assessOpportunityFee(gbpPaidOpp)).toEqual({
      kind: 'paid_non_usd',
      amount: 5,
      currency: 'GBP',
    });
    expect(assessOpportunityFee(unknownFeeOpp)).toEqual({ kind: 'unknown' });

    expect(formatCampaignFeeLabel(assessOpportunityFee(freeOpp))).toBe('Free ($0)');
    expect(formatCampaignFeeLabel(assessOpportunityFee(gbpPaidOpp))).toBe('5 GBP (non-USD)');
    expect(formatCampaignFeeLabel(assessOpportunityFee(unknownFeeOpp))).toBe(
      'Unknown fee (verify)',
    );

    const plan = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [freeOpp, usdPaidOpp, gbpPaidOpp, eurPaidOpp, unknownFeeOpp],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 5.5,
      maxWave1Size: 5,
    });

    expect(plan.inputErrors).toEqual([]);
    // Only confirmed free and confirmed USD <= $5.50 can enter Wave 1
    expect(plan.wave1.map((t) => t.opportunity.id).sort()).toEqual(['opp-free', 'opp-usd-paid']);
    expect(plan.wave1ConfirmedUsdFee).toBe(3.5);
    expect(plan.remainingUsdBudget).toBe(2);
    expect(plan.unverifiedFeeCount).toBe(3);

    // GBP, EUR, and unknown fees must NOT be in Wave 1 and must carry explicit warnings
    const nonWave1 = [...plan.wave2, ...plan.wave3];
    const gbpTarget = nonWave1.find((t) => t.opportunity.id === 'opp-gbp-paid');
    const unknownTarget = nonWave1.find((t) => t.opportunity.id === 'opp-unknown-fee');
    expect(gbpTarget?.warnings.some((w) => w.includes('GBP'))).toBe(true);
    expect(unknownTarget?.warnings.some((w) => w.toLowerCase().includes('unknown'))).toBe(true);

    // Submission Packet must distinguish confirmed vs manual verification fees
    if (unknownTarget !== undefined) {
      const packet = buildSubmissionPacket(unknownTarget, SAMPLE_WORK);
      expect(packet.markdown).toContain('UNKNOWN FEE — manual verification required');
      expect(packet.markdown).not.toContain('Estimated Fee: $0');
    }
    if (gbpTarget !== undefined) {
      const packet = buildSubmissionPacket(gbpTarget, SAMPLE_WORK);
      expect(packet.markdown).toContain('5 GBP (non-USD');
    }
  });

  it('enforces strict $0 budget boundaries by dispatching only confirmed free markets into Wave 1', () => {
    const freeOpp = makeOpportunity({
      id: 'opp-free-only',
      fee: { kind: 'known', amount: 0, currency: 'USD' },
    });
    const paidOpp = makeOpportunity({
      id: 'opp-paid-3',
      fee: { kind: 'known', amount: 3, currency: 'USD' },
    });
    const unknownOpp = makeOpportunity({
      id: 'opp-unknown-0',
      fee: { kind: 'unknown' },
    });

    const plan = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [freeOpp, paidOpp, unknownOpp],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 0,
      maxWave1Size: 5,
    });

    expect(plan.wave1.map((t) => t.opportunity.id)).toEqual(['opp-free-only']);
    expect(plan.wave1ConfirmedUsdFee).toBe(0);
    expect(plan.remainingUsdBudget).toBe(0);
  });
});

describe('P0.2 — SubmissionTracker Financial Data Integrity', () => {
  it('logs Wave 1 as planned with NO submittedAt and NO feePaidAmount/feePaidCurrency while preserving existing records', () => {
    const paidOpp = makeOpportunity({
      id: 'opp-paid-5',
      fee: { kind: 'known', amount: 5, currency: 'USD' },
      aiPolicy: { status: 'conditional', summary: 'Disclosure required for AI editing.' },
    });
    const existingTracker: TrackerState = {
      works: [
        {
          id: 'existing-work-1',
          title: 'Existing Poem',
          genre: 'poetry',
          wordCount: 250,
          language: 'en',
          previouslyPublished: false,
          aiDisclosure: 'editing_only',
          createdAt: '2026-11-01T00:00:00Z',
          updatedAt: '2026-11-01T00:00:00Z',
        },
      ],
      submissions: [
        {
          id: 'existing-sub-1',
          workId: 'existing-work-1',
          opportunityId: 'other-journal',
          publisherName: 'Other Journal',
          opportunityTitle: 'Fall Issue',
          status: 'submitted',
          submittedAt: '2026-11-02',
          feePaidAmount: 3,
          feePaidCurrency: 'USD',
          createdAt: '2026-11-02T00:00:00Z',
          updatedAt: '2026-11-02T00:00:00Z',
        },
      ],
    };

    const newWork: CampaignWorkProfile = {
      title: 'The Copper Ferry',
      genre: 'fiction',
      wordCount: 3000,
      simultaneousAllowed: true,
      previouslyPublished: false,
      aiDisclosure: 'editing_only',
      authorName: 'Doro Lin',
      authorBio: 'Bio.',
    };

    const plan = buildSubmissionCampaign({
      work: newWork,
      opportunities: [paidOpp],
      trackerState: existingTracker,
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 3,
    });

    const synced = buildWave1TrackerSync({
      plan,
      work: newWork,
      trackerState: existingTracker,
      nowIso: '2026-12-23T12:00:00Z',
    });

    expect(synced.ok).toBe(true);
    if (!synced.ok) return;
    expect(synced.addedCount).toBe(1);
    const createdSub = synced.nextState.submissions[0];
    expect(createdSub?.status).toBe('planned');
    expect(createdSub?.submittedAt).toBeUndefined();
    expect(createdSub?.feePaidAmount).toBeUndefined();
    expect(createdSub?.feePaidCurrency).toBeUndefined();
    expect(createdSub?.notes).toContain('unpaid');

    // Existing records preserved verbatim
    expect(synced.nextState.submissions).toContainEqual(existingTracker.submissions[0]);
    expect(synced.nextState.works).toContainEqual(existingTracker.works[0]);

    // Created work preserves 4-state aiDisclosure
    const createdWork = synced.nextState.works.find((w) => w.id === synced.targetWorkId);
    expect(createdWork?.aiDisclosure).toBe('editing_only');

    // Re-running sync does not duplicate
    const secondSync = buildWave1TrackerSync({
      plan,
      work: { ...newWork, workId: synced.targetWorkId },
      trackerState: synced.nextState,
      nowIso: '2026-12-23T12:05:00Z',
    });
    expect(secondSync.ok).toBe(true);
    if (!secondSync.ok) return;
    expect(secondSync.addedCount).toBe(0);
    expect(secondSync.skippedDuplicateCount).toBe(1);
  });

  it('rejects nonexistent workId and invalid nowIso without creating orphan records or falling back to Date.now()', () => {
    const openOpp = makeOpportunity({ id: 'opp-valid-free' });
    const existingTracker: TrackerState = {
      works: [
        {
          id: 'real-work-1',
          title: 'Real Work',
          genre: 'fiction',
          wordCount: 3000,
          language: 'en',
          previouslyPublished: false,
          aiDisclosure: 'none',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
      submissions: [],
    };
    const plan = buildSubmissionCampaign({
      work: { ...SAMPLE_WORK, workId: 'real-work-1' },
      opportunities: [openOpp],
      trackerState: existingTracker,
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 2,
    });

    // Nonexistent workId must fail closed (never create orphan SubmissionRecord)
    const orphanAttempt = buildWave1TrackerSync({
      plan,
      work: { ...SAMPLE_WORK, workId: 'nonexistent-work-999' },
      trackerState: existingTracker,
      nowIso: '2026-12-23T12:00:00Z',
    });
    expect(orphanAttempt.ok).toBe(false);
    if (!orphanAttempt.ok) {
      expect(orphanAttempt.error).toContain('nonexistent-work-999');
    }

    // Invalid or empty nowIso must fail closed (never fall back to Date.now())
    const badTimestamp = buildWave1TrackerSync({
      plan,
      work: { ...SAMPLE_WORK, workId: 'real-work-1' },
      trackerState: existingTracker,
      nowIso: 'not-a-real-timestamp',
    });
    expect(badTimestamp.ok).toBe(false);
    if (!badTimestamp.ok) {
      expect(badTimestamp.error).toContain('Invalid nowIso');
    }

    const emptyTimestamp = buildWave1TrackerSync({
      plan,
      work: { ...SAMPLE_WORK, workId: 'real-work-1' },
      trackerState: existingTracker,
      nowIso: '   ',
    });
    expect(emptyTimestamp.ok).toBe(false);

    // Valid existing workId succeeds deterministically
    const validSync = buildWave1TrackerSync({
      plan,
      work: { ...SAMPLE_WORK, workId: 'real-work-1' },
      trackerState: existingTracker,
      nowIso: '2026-12-23T12:00:00Z',
    });
    expect(validSync.ok).toBe(true);
    if (validSync.ok) {
      expect(validSync.targetWorkId).toBe('real-work-1');
      expect(validSync.addedCount).toBe(1);
      expect(validSync.nextState.works).toEqual(existingTracker.works);
      expect(validSync.nextState.submissions[0]?.workId).toBe('real-work-1');
    }
  });
});

describe('P0.3 — Simultaneous-Submission Conflict Handling', () => {
  it('blocks Wave 1 completely when work has an active Tracker submission and simultaneousAllowed is false', () => {
    const oppA = makeOpportunity({ id: 'opp-a', publisher: 'Journal A' });
    const oppB = makeOpportunity({ id: 'opp-b', publisher: 'Journal B' });

    const plan = buildSubmissionCampaign({
      work: { ...SAMPLE_WORK, simultaneousAllowed: false },
      opportunities: [oppA, oppB],
      trackerState: {
        works: [],
        submissions: [
          {
            id: 'sub-active-1',
            workId: 'work-salt-clock',
            opportunityId: 'opp-a',
            publisherName: 'Journal A',
            opportunityTitle: 'Call for opp-a',
            status: 'under_review',
            createdAt: '2026-12-10T00:00:00Z',
            updatedAt: '2026-12-10T00:00:00Z',
          },
        ],
      },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 20,
      maxWave1Size: 3,
    });

    expect(plan.wave1).toEqual([]);
    expect(plan.wave1Block?.code).toBe('work_exclusive_with_active_tracker');
    expect(plan.wave1Block?.blockingPublishers).toContain('Journal A');
    expect(plan.wave2.map((t) => t.opportunity.id)).toContain('opp-b');
  });

  it('blocks Wave 1 when an active Tracker submission is at an exclusive publisher, even if simultaneousAllowed is true', () => {
    const exclusiveActive = makeOpportunity({
      id: 'opp-exclusive-active',
      publisher: 'Exclusive Review',
      simultaneousSubmissions: 'disallowed',
    });
    const openSimultaneous = makeOpportunity({
      id: 'opp-sim-open',
      publisher: 'Open Review',
      simultaneousSubmissions: 'allowed',
    });

    const plan = buildSubmissionCampaign({
      work: { ...SAMPLE_WORK, simultaneousAllowed: true },
      opportunities: [exclusiveActive, openSimultaneous],
      trackerState: {
        works: [],
        submissions: [
          {
            id: 'sub-excl-1',
            workId: 'work-salt-clock',
            opportunityId: 'opp-exclusive-active',
            publisherName: 'Exclusive Review',
            opportunityTitle: 'Call',
            status: 'submitted',
            createdAt: '2026-12-10T00:00:00Z',
            updatedAt: '2026-12-10T00:00:00Z',
          },
        ],
      },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 20,
      maxWave1Size: 3,
    });

    expect(plan.wave1).toEqual([]);
    expect(plan.wave1Block?.code).toBe('active_exclusive_submission_in_tracker');
    expect(plan.wave1Block?.blockingPublishers).toContain('Exclusive Review');
  });

  it('never dispatches unknown or conditional simultaneous policies into Wave 1 regardless of ranking order or empty Wave 1', () => {
    // Unknown target ranked FIRST (free + exact genre + evidence -> outranks paid allowed B & C)
    const unknownTop = makeOpportunity({
      id: 'opp-unknown-top',
      publisher: 'Alpha Unknown Review',
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'unknown',
    });
    const conditionalTop = makeOpportunity({
      id: 'opp-conditional-top',
      publisher: 'Alpha Conditional Review',
      fee: { kind: 'known', amount: 0, currency: 'USD' },
      simultaneousSubmissions: 'conditional',
    });
    // Allowed targets with slightly lower score ($5 paid fee) so unknown/conditional rank FIRST
    const allowedB = makeOpportunity({
      id: 'opp-allowed-b',
      publisher: 'Beta Allowed Review',
      fee: { kind: 'known', amount: 5, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
    });
    const allowedC = makeOpportunity({
      id: 'opp-allowed-c',
      publisher: 'Gamma Allowed Review',
      fee: { kind: 'known', amount: 5, currency: 'USD' },
      simultaneousSubmissions: 'allowed',
    });
    // Unknown/conditional targets ranked LAST (different genre + paid fee -> lowest score)
    const unknownLast = makeOpportunity({
      id: 'opp-unknown-last',
      publisher: 'Zeta Unknown Review',
      genres: ['poetry'],
      fee: { kind: 'known', amount: 10, currency: 'USD' },
      simultaneousSubmissions: 'unknown',
    });
    const conditionalLast = makeOpportunity({
      id: 'opp-conditional-last',
      publisher: 'Zeta Conditional Review',
      genres: ['poetry'],
      fee: { kind: 'known', amount: 10, currency: 'USD' },
      simultaneousSubmissions: 'conditional',
    });

    // 1. Unknown ranked first alongside multiple allowed targets (no active Tracker subs)
    const planUnknownFirst = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [unknownTop, allowedB, allowedC],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 20,
      maxWave1Size: 5,
    });
    expect(planUnknownFirst.wave1.map((t) => t.opportunity.id)).toEqual([
      'opp-allowed-b',
      'opp-allowed-c',
    ]);
    const heldUnknownFirst = planUnknownFirst.wave2.find(
      (t) => t.opportunity.id === 'opp-unknown-top',
    );
    expect(heldUnknownFirst?.waveReason).toContain('simultaneous-submission policy is unknown');

    // 2. Conditional ranked first alongside multiple allowed targets
    const planConditionalFirst = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [conditionalTop, allowedB, allowedC],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 20,
      maxWave1Size: 5,
    });
    expect(planConditionalFirst.wave1.map((t) => t.opportunity.id)).toEqual([
      'opp-allowed-b',
      'opp-allowed-c',
    ]);
    const heldCondFirst = planConditionalFirst.wave2.find(
      (t) => t.opportunity.id === 'opp-conditional-top',
    );
    expect(heldCondFirst?.waveReason).toContain('simultaneous-submission policy is conditional');

    // 3. Unknown & conditional ranked last alongside multiple allowed targets
    const planMixed = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [allowedB, allowedC, unknownLast, conditionalLast],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 50,
      maxWave1Size: 5,
    });
    expect(planMixed.wave1.map((t) => t.opportunity.id)).toEqual([
      'opp-allowed-b',
      'opp-allowed-c',
    ]);
    expect(planMixed.wave2.map((t) => t.opportunity.id).sort()).toEqual([
      'opp-conditional-last',
      'opp-unknown-last',
    ]);

    // 4. No active submissions and empty Wave 1 with ONLY unknown/conditional candidates -> Wave 1 stays empty
    const planOnlyUnverified = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [unknownTop, conditionalTop],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 20,
      maxWave1Size: 3,
    });
    expect(planOnlyUnverified.wave1).toEqual([]);
    expect(planOnlyUnverified.wave2.length).toBe(2);

    // 5. Existing active Tracker submission combined with unknown policy -> unknown still held out of Wave 1
    const planWithActiveSub = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [unknownTop, allowedB],
      trackerState: {
        works: [],
        submissions: [
          {
            id: 'sub-existing-allowed',
            workId: 'work-salt-clock',
            opportunityId: 'other-allowed-journal',
            publisherName: 'Other Allowed',
            opportunityTitle: 'Call',
            status: 'submitted',
            createdAt: '2026-12-10T00:00:00Z',
            updatedAt: '2026-12-10T00:00:00Z',
          },
        ],
      },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 20,
      maxWave1Size: 3,
    });
    expect(planWithActiveSub.wave1.map((t) => t.opportunity.id)).toEqual(['opp-allowed-b']);
    expect(planWithActiveSub.wave2.map((t) => t.opportunity.id)).toEqual(['opp-unknown-top']);
  });
});

describe('P1.1 — Cross-Catalog Source Merging & Synthetic Isolation', () => {
  it('merges built-in real, custom, and non-synthetic live OAW while isolating synthetic live fixtures', () => {
    const builtIn = makeOpportunity({ id: 'real-1', publisher: 'Built-In Real' });
    const customDup = makeOpportunity({ id: 'real-1', publisher: 'Shadow Attempt' });
    const customUnique = makeOpportunity({ id: 'custom-1', publisher: 'Custom Magazine' });
    const liveRealOpp = makeOpportunity({ id: 'live-real-1', publisher: 'Verified Live Press' });
    const liveSynthOpp = makeOpportunity({ id: 'live-synth-1', publisher: 'Fictional Demo Press' });

    const makeLiveRecord = (
      opportunity: Opportunity,
      synthetic: boolean,
    ): FederatedOpportunityRecord => {
      const checkable = buildDemoCheckableEntries([opportunity])[0];
      if (checkable === undefined) throw new Error('Expected checkable entry');
      return {
        nodeOrigin: `https://${opportunity.id}.example.org`,
        networkName: opportunity.id.replace(/-/g, '_'),
        opportunity,
        checkable,
        provenance: {
          peerOrigin: `https://${opportunity.id}.example.org`,
          artifactUrl: `https://${opportunity.id}.example.org/guidelines.json`,
          sha256: 'b'.repeat(64),
          bytes: 512,
          fetchedAt: '2026-12-23T00:00:00Z',
          attestation: 'peer-attested',
        },
        manifest: {
          ok: true,
          manifestUrl: `https://${opportunity.id}.example.org/agent-manifest.json`,
          networkNames: [opportunity.id.replace(/-/g, '_')],
          protocolHint: 'oaw-mvp-0.2',
        },
        latencyMs: 12,
        synthetic,
      };
    };

    const merged = mergeCampaignCandidateSources({
      builtInReal: [builtIn],
      customReal: [customDup, customUnique],
      liveRecords: [makeLiveRecord(liveRealOpp, false), makeLiveRecord(liveSynthOpp, true)],
    });

    expect(merged.opportunities.map((o) => o.id)).toEqual(['real-1', 'custom-1', 'live-real-1']);
    expect(merged.opportunities[0]?.publisher).toBe('Built-In Real');
    expect(merged.sourceById.get('real-1')).toBe('built_in_real');
    expect(merged.sourceById.get('custom-1')).toBe('custom_real');
    expect(merged.sourceById.get('live-real-1')).toBe('live_oaw_peer_attested');
    expect(merged.counts).toEqual({
      builtInReal: 1,
      customReal: 1,
      liveOawPeerAttested: 1,
      excludedSyntheticLive: 1,
      skippedDuplicates: 1,
    });

    // Peer-attested remote OAW targets must carry explicit manual identity/endpoint warnings
    const peerPlan = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: merged.opportunities,
      sourceById: merged.sourceById,
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 5,
    });
    const peerTarget = peerPlan.wave1.find((t) => t.opportunity.id === 'live-real-1');
    expect(peerTarget?.source).toBe('live_oaw_peer_attested');
    expect(
      peerTarget?.warnings.some((w) => w.includes('NOT independently verified by WaveHunter')),
    ).toBe(true);
    if (peerTarget !== undefined) {
      const peerPacket = buildSubmissionPacket(peerTarget, SAMPLE_WORK);
      expect(peerPacket.markdown).toContain('Peer-attested remote OAW node');
      expect(peerPacket.markdown).toContain('Peer-Attested Identity Check');
    }

    const groups = buildNodeStudioSourceGroups({
      builtInReal: [builtIn],
      customReal: [customUnique],
      liveRecords: [makeLiveRecord(liveRealOpp, false)],
      syntheticDemo: [liveSynthOpp],
    });
    expect(groups.map((g) => g.groupId)).toEqual([
      'built_in_real',
      'custom_real',
      'live_oaw',
      'synthetic_demo',
    ]);
  });
});

describe('P1.2 — Blind-Review Detection & 4-State AI Disclosure', () => {
  it('detects all blind/anonymous review formulations and requires manual anonymization without claiming automation', () => {
    const formulations = [
      'We use double-blind review for all fiction contests.',
      'All essays undergo blind peer review.',
      'Anonymous review: do not include identifying headers.',
      'Upload an anonymized manuscript (.docx).',
      'Please remove your name and identifying information from the file.',
    ];

    for (const summary of formulations) {
      const opp = makeOpportunity({
        id: 'opp-blind-test',
        submissionRequirementsSummary: summary,
      });
      const plan = buildSubmissionCampaign({
        work: SAMPLE_WORK,
        opportunities: [opp],
        trackerState: { works: [], submissions: [] },
        asOfIso: '2026-12-23T00:00:00Z',
        budgetUsd: 10,
        maxWave1Size: 2,
      });
      const target = plan.wave1[0];
      expect(target).toBeDefined();
      if (target === undefined) continue;

      const detection = detectBlindReviewRules(target);
      expect(detection.detected, `Failed to detect: ${summary}`).toBe(true);

      const packet = buildSubmissionPacket(target, SAMPLE_WORK);
      expect(packet.blindReadingDetected).toBe(true);
      expect(packet.coverLetterEn).not.toContain('Doro Lin');
      expect(packet.markdown).toContain('manual manuscript anonymization still required');
      expect(packet.markdown).toContain('Manual Blind-Review Check 1');
      expect(packet.markdown).toContain('Manual Blind-Review Check 2');
      expect(packet.markdown).toContain('Manual Blind-Review Check 3');
    }
  });

  it('preserves all 4 WorkAiDisclosure states without fabricating human-only claims for unspecified or editing_only', () => {
    const strictHumanOpp = makeOpportunity({
      id: 'opp-strict-human',
      aiPolicy: { status: 'disallowed', summary: 'No AI-generated text.' },
    });
    const conditionalAiOpp = makeOpportunity({
      id: 'opp-conditional-ai',
      aiPolicy: { status: 'conditional', summary: 'AI copy-editing allowed with disclosure.' },
    });

    // editing_only is conservatively excluded on strict disallowed, allowed on conditional
    const editingPlan = buildSubmissionCampaign({
      work: { ...SAMPLE_WORK, aiDisclosure: 'editing_only' },
      opportunities: [strictHumanOpp, conditionalAiOpp],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 2,
    });
    expect(editingPlan.excluded.map((e) => e.opportunity.id)).toEqual(['opp-strict-human']);
    expect(editingPlan.wave1.map((t) => t.opportunity.id)).toEqual(['opp-conditional-ai']);
    if (editingPlan.wave1[0] !== undefined) {
      const pkt = buildSubmissionPacket(editingPlan.wave1[0], {
        ...SAMPLE_WORK,
        aiDisclosure: 'editing_only',
      });
      expect(pkt.coverLetterEn).toContain('copy-editing/proofreading');
      expect(pkt.coverLetterEn).not.toContain('no AI editing');
    }

    const unspecifiedPlan = buildSubmissionCampaign({
      work: { ...SAMPLE_WORK, aiDisclosure: 'unspecified' },
      opportunities: [strictHumanOpp],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 2,
    });
    expect(unspecifiedPlan.wave1[0]?.warnings.some((w) => w.includes('unspecified'))).toBe(true);
    if (unspecifiedPlan.wave1[0] !== undefined) {
      const pkt = buildSubmissionPacket(unspecifiedPlan.wave1[0], {
        ...SAMPLE_WORK,
        aiDisclosure: 'unspecified',
      });
      expect(pkt.coverLetterEn).toContain('ACTION REQUIRED');
      expect(pkt.coverLetterEn).not.toContain('entirely human-authored');
    }

    const assistedPlan = buildSubmissionCampaign({
      work: { ...SAMPLE_WORK, aiDisclosure: 'assisted_drafting' },
      opportunities: [strictHumanOpp],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 2,
    });
    expect(assistedPlan.excluded[0]?.reasonCode).toBe('ai_policy_conflict');
  });
});

describe('P2 — Timezone Deadlines, Strict Inputs & Edge Cases', () => {
  it('compares deadline UTC instants across timezone offsets rather than naive YYYY-MM-DD strings', () => {
    // 2026-12-23T02:00:00+08:00 === 2026-12-22T18:00:00Z (PASSED as of 2026-12-23T00:00:00Z)
    const passedWithOffset = makeOpportunity({
      id: 'opp-tz-passed',
      deadline: { kind: 'known', at: '2026-12-23T02:00:00+08:00', timezone: 'Asia/Taipei' },
    });
    // 2026-12-22T22:00:00-05:00 === 2026-12-23T03:00:00Z (STILL OPEN as of 2026-12-23T00:00:00Z)
    const openWithOffset = makeOpportunity({
      id: 'opp-tz-open',
      deadline: { kind: 'known', at: '2026-12-22T22:00:00-05:00', timezone: 'America/New_York' },
    });

    const plan = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [passedWithOffset, openWithOffset],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 5,
    });

    expect(plan.excluded.find((e) => e.opportunity.id === 'opp-tz-passed')?.reasonCode).toBe(
      'deadline_passed',
    );
    expect(plan.wave1.map((t) => t.opportunity.id)).toEqual(['opp-tz-open']);
  });

  it('rejects invalid inputs without silently substituting defaults and handles empty/duplicate catalogs cleanly', () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;

    const invalidPlan = buildSubmissionCampaign({
      work: { ...SAMPLE_WORK, wordCount: Number.NaN },
      opportunities: catalog.value.opportunities,
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: -5,
      maxWave1Size: 0,
    });

    expect(invalidPlan.inputErrors.length).toBe(3);
    expect(invalidPlan.wave1).toEqual([]);
    expect(invalidPlan.wave2).toEqual([]);
    expect(invalidPlan.wave3).toEqual([]);

    const emptyPlan = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: [],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 3,
    });
    expect(emptyPlan.inputErrors).toEqual([]);
    expect(emptyPlan.totalScreened).toBe(0);
    expect(emptyPlan.wave1).toEqual([]);

    const dupOpp = makeOpportunity({ id: 'dup-id', evidence: [] });
    const dedupPlan = buildSubmissionCampaign({
      work: { ...SAMPLE_WORK, authorName: '', authorBio: '' },
      opportunities: [dupOpp, dupOpp],
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00Z',
      budgetUsd: 10,
      maxWave1Size: 3,
    });
    expect(dedupPlan.totalScreened).toBe(1);
    expect(
      dedupPlan.wave1[0]?.warnings.some((w) => w.includes('No verbatim guideline evidence')),
    ).toBe(true);
  });
});
