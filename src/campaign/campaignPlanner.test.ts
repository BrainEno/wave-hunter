import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import { buildSubmissionCampaign, type CampaignWorkProfile } from './campaignPlanner';
import { buildSubmissionPacket } from './packetBuilder';

const SAMPLE_WORK: CampaignWorkProfile = {
  workId: 'work-salt-clock',
  title: 'The Salt Clock',
  genre: 'fiction',
  wordCount: 3500,
  simultaneousAllowed: true,
  previouslyPublished: false,
  aiAssisted: false,
  authorName: 'Doro Lin',
  authorBio: 'Doro Lin is a bilingual fiction writer based in Taipei.',
};

describe('Multi-Wave Submission Campaign Planner & Packet Builder', () => {
  it('partitions eligible real publishers into Waves 1-3 while respecting budget and maxWave1Size', () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;

    const plan = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: catalog.value.opportunities,
      trackerState: { works: [], submissions: [] },
      asOfIso: '2026-12-23T00:00:00.000Z',
      budgetUsd: 10,
      maxWave1Size: 3,
    });

    expect(plan.totalScreened).toBe(catalog.value.opportunities.length);
    expect(plan.eligibleCount + plan.excludedCount).toBe(plan.totalScreened);
    expect(plan.wave1.length).toBeGreaterThan(0);
    expect(plan.wave1.length).toBeLessThanOrEqual(3);
    expect(plan.wave1EstimatedFeeUsd).toBeLessThanOrEqual(10);
    expect(plan.remainingBudgetUsd).toBeGreaterThanOrEqual(0);
  });

  it('excludes active submissions in Tracker and flags exclusive conflicts deterministically', () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;

    const firstOpen = catalog.value.opportunities.find((o) => o.status !== 'closed');
    expect(firstOpen).toBeDefined();
    if (firstOpen === undefined) return;

    const plan = buildSubmissionCampaign({
      work: SAMPLE_WORK,
      opportunities: catalog.value.opportunities,
      trackerState: {
        works: [],
        submissions: [
          {
            id: 'sub-1',
            workId: 'work-salt-clock',
            opportunityId: firstOpen.id,
            publisherName: firstOpen.publisher,
            opportunityTitle: firstOpen.title,
            status: 'submitted',
            createdAt: '2026-12-20T00:00:00.000Z',
            updatedAt: '2026-12-20T00:00:00.000Z',
          },
        ],
      },
      asOfIso: '2026-12-23T00:00:00.000Z',
      budgetUsd: 20,
      maxWave1Size: 4,
    });

    expect(plan.activeTrackerCountForWork).toBe(1);
    const activeExcluded = plan.excluded.find((e) => e.opportunity.id === firstOpen.id);
    expect(activeExcluded?.reasonCode).toBe('already_active_in_tracker');
  });

  it('builds a tailored Submission Packet and automatically strips author name when blind reading is detected', () => {
    const catalog = loadRealCatalog();
    expect(catalog.ok).toBe(true);
    if (!catalog.ok) return;

    const opp = catalog.value.opportunities[0];
    expect(opp).toBeDefined();
    if (opp === undefined) return;

    const blindOpp = {
      ...opp,
      submissionRequirementsSummary:
        'All submissions are read blind. Remove your name from the manuscript.',
    };
    const packet = buildSubmissionPacket(
      {
        opportunity: blindOpp,
        wave: 1,
        estimatedFeeUsd: 0,
        score: {
          total: 90,
          genreScore: 35,
          wordCountScore: 20,
          feeScore: 20,
          simultaneousScore: 15,
          evidenceScore: 10,
        },
        requiresExclusiveHandling: false,
        waveReason: 'Top fit',
      },
      SAMPLE_WORK,
    );

    expect(packet.blindReadingDetected).toBe(true);
    expect(packet.coverLetterEn).not.toContain('Doro Lin');
    expect(packet.markdown).toContain('BLIND READING MODE');
    expect(packet.markdown).toContain(blindOpp.officialSubmissionUrl);
  });
});
