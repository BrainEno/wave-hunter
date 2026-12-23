import { beforeEach, describe, expect, it } from 'vitest';
import { buildCustomOpportunity, extractGuidelinesFromText } from './guidelineExtractor';
import {
  CUSTOM_CATALOG_STORAGE_KEY,
  loadCustomOpportunities,
  parseCustomCatalogImport,
  persistCustomOpportunities,
  serializeCustomCatalogBundle,
} from './storage';

function createSampleCustomOpp() {
  const text = 'Free to submit. Fiction up to 5,000 words.';
  const draft = extractGuidelinesFromText(text, 'https://sample-mag.example/submit');
  return buildCustomOpportunity({
    publisher: 'Sample Literary Magazine',
    title: 'Sample Literary — Short Fiction',
    officialSubmissionUrl: 'https://sample-mag.example/submit',
    opportunityType: 'magazine',
    status: 'open',
    genres: draft.genres,
    wordCount: draft.wordCount,
    fee: draft.fee,
    simultaneousSubmissions: draft.simultaneousSubmissions,
    previouslyPublished: draft.previouslyPublished,
    aiPolicy: draft.aiPolicy,
    deadline: draft.deadline,
    rightsSummary: '',
    submissionRequirementsSummary: text,
    excerpts: draft.excerpts,
    nowIso: '2026-12-23T06:00:00.000Z',
  });
}

describe('Custom Catalog Local Storage & Portable JSON Import/Export', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (k: string) => store.get(k) ?? null,
          setItem: (k: string, v: string) => {
            store.set(k, v);
          },
          removeItem: (k: string) => {
            store.delete(k);
          },
          clear: () => {
            store.clear();
          },
        },
      },
    });
  });

  it('persists, reloads, serializes, and re-imports valid custom opportunities', () => {
    const opp = createSampleCustomOpp();
    persistCustomOpportunities([opp]);

    const loaded = loadCustomOpportunities();
    expect(loaded.skippedInvalidCount).toBe(0);
    expect(loaded.opportunities).toHaveLength(1);
    expect(loaded.opportunities[0]?.publisher).toBe('Sample Literary Magazine');

    const bundleJson = serializeCustomCatalogBundle([opp]);
    const imported = parseCustomCatalogImport(bundleJson);
    expect(imported.ok).toBe(true);
    if (imported.ok) {
      expect(imported.opportunities).toHaveLength(1);
    }
  });

  it('fails closed on corrupt localStorage and rejects malformed JSON imports', () => {
    window.localStorage.setItem(CUSTOM_CATALOG_STORAGE_KEY, '{not-valid-json');
    const corrupt = loadCustomOpportunities();
    expect(corrupt.opportunities).toEqual([]);
    expect(corrupt.skippedInvalidCount).toBe(1);

    const badImport = parseCustomCatalogImport(
      JSON.stringify({ opportunities: [{ id: 'broken' }] }),
    );
    expect(badImport.ok).toBe(false);
  });

  it('rejects duplicate IDs and built-in reserved catalog IDs on import and reload', () => {
    const opp = createSampleCustomOpp();
    const dupImport = parseCustomCatalogImport(JSON.stringify({ opportunities: [opp, opp] }));
    expect(dupImport.ok).toBe(false);
    if (!dupImport.ok) {
      expect(dupImport.error).toContain('duplicate opportunity id');
    }

    const reserved = new Set<string>([opp.id]);
    const collidingImport = parseCustomCatalogImport(
      JSON.stringify({ opportunities: [opp] }),
      reserved,
    );
    expect(collidingImport.ok).toBe(false);
    if (!collidingImport.ok) {
      expect(collidingImport.error).toContain('collides with a built-in');
    }

    persistCustomOpportunities([opp]);
    const filteredLoad = loadCustomOpportunities(reserved);
    expect(filteredLoad.opportunities).toEqual([]);
    expect(filteredLoad.skippedInvalidCount).toBe(1);
  });
});
