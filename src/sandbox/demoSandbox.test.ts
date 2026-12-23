import { beforeEach, describe, expect, it } from 'vitest';
import { buildSubmissionCampaign } from '../campaign/campaignPlanner';
import { buildSubmissionPacket } from '../campaign/packetBuilder';
import { mergeCampaignCandidateSources } from '../campaign/sourceMerge';
import { loadDemoCatalog } from '../data/demoCatalog';
import { loadRealCatalog } from '../data/realCatalog';
import {
  exportTrackerToJson,
  importTrackerFromJson,
  loadTrackerState,
  persistTrackerState,
} from '../tracker/storage';
import { TRACKER_STORAGE_KEY, type TrackerState } from '../tracker/types';
import {
  DEMO_SANDBOX_MODE_STORAGE_KEY,
  DEMO_STARTER_WORK_ID,
  DEMO_TRACKER_EXPORT_SCHEMA,
  DEMO_TRACKER_STORAGE_KEY,
  buildDemoCampaignCandidates,
  createInitialDemoTrackerState,
  exportDemoTrackerToCsv,
  exportDemoTrackerToJson,
  exportDemoTrackerToMarkdown,
  loadDemoTrackerState,
  loadPersistedSandboxActive,
  persistDemoTrackerState,
  persistSandboxActive,
  resetDemoTrackerState,
} from './demoSandbox';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.get(key) ?? null;
    },
    key(index: number) {
      return [...map.keys()][index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, value);
    },
  };
}

describe('Fictional Demo Sandbox isolation', () => {
  const realCatalog = loadRealCatalog();
  const demoCatalog = loadDemoCatalog();
  if (!realCatalog.ok || !demoCatalog.ok) {
    throw new Error('Failed to load built-in catalogs for sandbox test');
  }
  const realOpps = realCatalog.value.opportunities;
  const demoOpps = demoCatalog.value.opportunities;
  const realIds = new Set(realOpps.map((o) => o.id));

  beforeEach(() => {
    const local = createMemoryStorage();
    const session = createMemoryStorage();
    Object.defineProperty(globalThis, 'window', {
      value: { localStorage: local, sessionStorage: session },
      configurable: true,
      writable: true,
    });
  });

  it('blocks any real publisher ID from entering demo campaign candidates', () => {
    const leaked = [...demoOpps, realOpps[0]!];
    const result = buildDemoCampaignCandidates({
      syntheticDemo: leaked,
      realIdsToBlock: realIds,
    });

    expect(result.mode).toBe('fictional_demo');
    expect(result.counts.blockedRealCount).toBe(1);
    expect(result.counts.syntheticDemo).toBe(demoOpps.length);
    for (const opp of result.opportunities) {
      expect(realIds.has(opp.id)).toBe(false);
      expect(result.sourceById.get(opp.id)).toBe('synthetic_demo');
    }
  });

  it('preserves production mergeCampaignCandidateSources behavior unchanged', () => {
    const merged = mergeCampaignCandidateSources({
      builtInReal: realOpps,
      customReal: [],
      liveRecords: [],
    });
    expect(merged.counts.builtInReal).toBe(25);
    expect(merged.opportunities.length).toBe(25);
  });

  it('keeps unknown/conditional simultaneous policies fail-closed and stamps synthetic warnings in demo campaigns & packets', () => {
    const demoCandidates = buildDemoCampaignCandidates({
      syntheticDemo: demoOpps,
      realIdsToBlock: realIds,
    });
    const work = {
      title: 'The Lantern Keeper of Glass Harbor (Fictional Sample)',
      genre: 'fiction' as const,
      wordCount: 3200,
      budgetUsd: 25,
      maxWave1: 4,
      simultaneousAllowed: true,
      previouslyPublished: false,
      aiDisclosure: 'none' as const,
      authorName: 'Demo Author',
      authorBio: 'Fictional bio.',
    };

    const plan = buildSubmissionCampaign({
      work,
      opportunities: demoCandidates.opportunities,
      sourceById: demoCandidates.sourceById,
      trackerState: createInitialDemoTrackerState(),
      budgetUsd: 25,
      maxWave1Size: 3,
      asOfIso: '2026-12-20T00:00:00.000Z',
    });

    // No unknown or conditional simultaneous policy may ever enter Wave 1
    for (const t of plan.wave1) {
      expect(t.opportunity.simultaneousSubmissions).not.toBe('unknown');
      expect(t.opportunity.simultaneousSubmissions).not.toBe('conditional');
      expect(t.source).toBe('synthetic_demo');
      expect(t.warnings.some((w) => w.includes('Fictional Demo Fixture'))).toBe(true);
    }

    const sampleTarget = plan.wave1[0] ?? plan.wave2[0] ?? plan.wave3[0];
    expect(sampleTarget).toBeDefined();
    const packet = buildSubmissionPacket(sampleTarget!, work);
    expect(packet.fileName.startsWith('SYNTHETIC-DEMO-')).toBe(true);
    expect(packet.markdown).toContain('[SYNTHETIC DEMO — FICTIONAL]');
    expect(packet.markdown).toContain('schema-validated only; NOT real-world publisher guidelines');
    expect(packet.markdown).toContain('Fictional Demo Fixture Notice');
  });

  it('isolates Demo Tracker storage from real Tracker and never deletes real data on demo reset', () => {
    const realState: TrackerState = {
      works: [
        {
          id: 'real-work-1',
          title: 'Real Author Story',
          genre: 'fiction',
          wordCount: 4100,
          language: 'English',
          previouslyPublished: false,
          aiDisclosure: 'none',
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-20T00:00:00.000Z',
        },
      ],
      submissions: [],
    };
    persistTrackerState(realState);

    const demoInitial = loadDemoTrackerState();
    expect(demoInitial.works.some((w) => w.id === DEMO_STARTER_WORK_ID)).toBe(true);
    expect(demoInitial.works.some((w) => w.id === 'real-work-1')).toBe(false);

    const demoWithSub: TrackerState = {
      ...demoInitial,
      submissions: [
        {
          id: 'demo-sub-1',
          workId: DEMO_STARTER_WORK_ID,
          opportunityId: demoOpps[0]!.id,
          publisherName: demoOpps[0]!.publisher,
          opportunityTitle: demoOpps[0]!.title,
          status: 'planned',
          createdAt: '2026-12-20T00:00:00.000Z',
          updatedAt: '2026-12-20T00:00:00.000Z',
        },
      ],
    };
    persistDemoTrackerState(demoWithSub);

    // Distinct physical storage keys
    expect(window.localStorage.getItem(DEMO_TRACKER_STORAGE_KEY)).toContain('demo-sub-1');
    expect(window.localStorage.getItem(TRACKER_STORAGE_KEY)).not.toContain('demo-sub-1');

    // Resetting demo state leaves real Tracker 100% intact
    const reset = resetDemoTrackerState();
    expect(reset.submissions.length).toBe(0);
    expect(reset.works[0]?.id).toBe(DEMO_STARTER_WORK_ID);

    const realAfterReset = loadTrackerState();
    expect(realAfterReset.works).toHaveLength(1);
    expect(realAfterReset.works[0]?.title).toBe('Real Author Story');
  });

  it('prevents synthetic demo exports from being imported into the real production Tracker', () => {
    const demoJson = exportDemoTrackerToJson(
      createInitialDemoTrackerState(),
      '2026-12-20T00:00:00.000Z',
    );
    expect(demoJson).toContain(DEMO_TRACKER_EXPORT_SCHEMA);
    expect(demoJson).toContain('"syntheticDemoOnly": true');

    // Production importer MUST reject synthetic demo export schema fail-closed
    const importAttempt = importTrackerFromJson(demoJson);
    expect(importAttempt.ok).toBe(false);

    // Production export still uses real schema
    const realJson = exportTrackerToJson(
      { works: [], submissions: [] },
      '2026-12-20T00:00:00.000Z',
    );
    expect(importTrackerFromJson(realJson).ok).toBe(true);

    // CSV & Markdown exports carry explicit synthetic provenance
    expect(exportDemoTrackerToCsv(createInitialDemoTrackerState())).toContain('provenance');
    expect(
      exportDemoTrackerToMarkdown(createInitialDemoTrackerState(), '2026-12-20T00:00:00.000Z'),
    ).toContain('[SYNTHETIC DEMO — FICTIONAL DATA ONLY]');
  });

  it('persists sandbox mode across tab reload in sessionStorage only', () => {
    expect(loadPersistedSandboxActive()).toBe(false);
    persistSandboxActive(true);
    expect(window.sessionStorage.getItem(DEMO_SANDBOX_MODE_STORAGE_KEY)).toBe('1');
    expect(loadPersistedSandboxActive()).toBe(true);
    persistSandboxActive(false);
    expect(loadPersistedSandboxActive()).toBe(false);
  });
});
