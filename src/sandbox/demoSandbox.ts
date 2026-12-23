/**
 * Isolated Fictional-Only Submission Demo Sandbox.
 *
 * Provides compile-time and runtime isolation between production real-publisher
 * workflows and the fictional competition/product demonstration sandbox:
 *   1. Dedicated localStorage namespace (`wavehunter.demo_sandbox.tracker.v1`),
 *      physically separate from production (`wavehunter.tracker.v1`).
 *   2. Dedicated sessionStorage mode key (`wavehunter.demo_sandbox.mode.v1`) so
 *      reloading a tab in Synthetic Demo mode preserves the sandbox without
 *      changing fresh-visit production defaults.
 *   3. Typed `DemoCampaignSourceResult` builder that explicitly blocks any ID
 *      present in `realCatalog.ts` so real publisher records can never leak
 *      into demo campaigns or packets.
 *   4. Distinct export schema (`wavehunter.synthetic_demo_tracker.v1`) that
 *      fails closed if someone attempts to import demo data into the real
 *      Submission Tracker.
 *
 * 100% browser-local, zero network calls, zero manuscript prose ever stored.
 */

import type { Opportunity } from '../domain/opportunity';
import { assertNoManuscriptInExport, escapeCsvCell } from '../export/dossierExporter';
import type { TrackerState, TrackerStorageEnvelope } from '../tracker/types';
import { TRACKER_STORAGE_VERSION } from '../tracker/types';
import { recoverTrackerStateFromStorage } from '../tracker/validation';

export const DEMO_TRACKER_STORAGE_KEY = 'wavehunter.demo_sandbox.tracker.v1';
export const DEMO_SANDBOX_MODE_STORAGE_KEY = 'wavehunter.demo_sandbox.mode.v1';
export const DEMO_TRACKER_EXPORT_SCHEMA = 'wavehunter.synthetic_demo_tracker.v1' as const;

export const DEMO_STARTER_WORK_ID = 'demo-work-lantern-tide';

export interface DemoCampaignSourceResult {
  readonly mode: 'fictional_demo';
  readonly opportunities: readonly Opportunity[];
  readonly sourceById: ReadonlyMap<string, 'synthetic_demo'>;
  readonly counts: {
    readonly syntheticDemo: number;
    readonly blockedRealCount: number;
    readonly skippedDuplicates: number;
  };
}

/**
 * Build a strictly fictional-only campaign candidate set for Demo Sandbox mode.
 * Any opportunity whose ID collides with the real-publisher catalog is
 * deterministically blocked and counted in `blockedRealCount`.
 */
export function buildDemoCampaignCandidates(input: {
  readonly syntheticDemo: readonly Opportunity[];
  readonly realIdsToBlock: ReadonlySet<string>;
}): DemoCampaignSourceResult {
  const opportunities: Opportunity[] = [];
  const sourceById = new Map<string, 'synthetic_demo'>();
  const seenIds = new Set<string>();
  let blockedRealCount = 0;
  let skippedDuplicates = 0;

  for (const opp of input.syntheticDemo) {
    if (input.realIdsToBlock.has(opp.id)) {
      blockedRealCount += 1;
      continue;
    }
    if (seenIds.has(opp.id)) {
      skippedDuplicates += 1;
      continue;
    }
    seenIds.add(opp.id);
    opportunities.push(opp);
    sourceById.set(opp.id, 'synthetic_demo');
  }

  return {
    mode: 'fictional_demo',
    opportunities,
    sourceById,
    counts: {
      syntheticDemo: opportunities.length,
      blockedRealCount,
      skippedDuplicates,
    },
  };
}

/** Clean, pre-seeded fictional starter state for the isolated Demo Tracker. */
export function createInitialDemoTrackerState(): TrackerState {
  return {
    works: [
      {
        id: DEMO_STARTER_WORK_ID,
        title: 'The Lantern Keeper of Glass Harbor (Fictional Sample)',
        genre: 'fiction',
        wordCount: 3200,
        previouslyPublished: false,
        aiDisclosure: 'none',
        language: 'English',
        createdAt: '2026-12-20T00:00:00.000Z',
        updatedAt: '2026-12-20T00:00:00.000Z',
        notes: 'SYNTHETIC DEMO WORK — Fictional metadata only; manuscript text is never stored.',
      },
    ],
    submissions: [],
  };
}

/** Load isolated Demo Tracker state from its dedicated localStorage namespace. */
export function loadDemoTrackerState(): TrackerState {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return createInitialDemoTrackerState();
  }
  try {
    const raw = window.localStorage.getItem(DEMO_TRACKER_STORAGE_KEY);
    if (raw === null || raw.trim() === '') {
      return createInitialDemoTrackerState();
    }
    const parsed: unknown = JSON.parse(raw);
    const recovered = recoverTrackerStateFromStorage(parsed).state;
    return recovered.works.length === 0 && recovered.submissions.length === 0
      ? createInitialDemoTrackerState()
      : recovered;
  } catch {
    return createInitialDemoTrackerState();
  }
}

/** Persist isolated Demo Tracker state strictly under `DEMO_TRACKER_STORAGE_KEY`. */
export function persistDemoTrackerState(state: TrackerState): void {
  assertNoManuscriptInExport(state, 'demoTrackerState');
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return;
  }
  const envelope: TrackerStorageEnvelope = {
    version: TRACKER_STORAGE_VERSION,
    works: state.works,
    submissions: state.submissions,
  };
  try {
    window.localStorage.setItem(DEMO_TRACKER_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // Ignore storage quota / private-browsing errors.
  }
}

/**
 * Reset the isolated Demo Tracker to its clean fictional starter state.
 * Never touches `wavehunter.tracker.v1` (real production Tracker storage).
 */
export function resetDemoTrackerState(): TrackerState {
  const fresh = createInitialDemoTrackerState();
  if (typeof window !== 'undefined' && window.localStorage !== undefined) {
    try {
      window.localStorage.removeItem(DEMO_TRACKER_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
  persistDemoTrackerState(fresh);
  return fresh;
}

/** Read whether the current browser tab is in Fictional Demo Sandbox mode. */
export function loadPersistedSandboxActive(): boolean {
  if (typeof window === 'undefined' || window.sessionStorage === undefined) {
    return false;
  }
  try {
    return window.sessionStorage.getItem(DEMO_SANDBOX_MODE_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Persist or clear Fictional Demo Sandbox mode for the current browser tab. */
export function persistSandboxActive(active: boolean): void {
  if (typeof window === 'undefined' || window.sessionStorage === undefined) {
    return;
  }
  try {
    if (active) {
      window.sessionStorage.setItem(DEMO_SANDBOX_MODE_STORAGE_KEY, '1');
    } else {
      window.sessionStorage.removeItem(DEMO_SANDBOX_MODE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors.
  }
}

/**
 * Export Demo Tracker JSON under a dedicated synthetic-only schema so it can
 * never be accidentally imported into the real production Submission Tracker.
 */
export function exportDemoTrackerToJson(state: TrackerState, exportedAtIso: string): string {
  const pkg = {
    schema: DEMO_TRACKER_EXPORT_SCHEMA,
    syntheticDemoOnly: true,
    warning: 'FICTIONAL DEMO SANDBOX DATA ONLY — NOT REAL SUBMISSIONS',
    exportedAt: exportedAtIso,
    manuscriptTextIncluded: false,
    works: state.works,
    submissions: state.submissions,
  };
  assertNoManuscriptInExport(pkg, 'demoTrackerExportJson');
  return JSON.stringify(pkg, null, 2);
}

/** Export Demo Tracker CSV with explicit synthetic provenance column. */
export function exportDemoTrackerToCsv(state: TrackerState): string {
  assertNoManuscriptInExport(state, 'demoTrackerExportCsv');
  const workMap = new Map(state.works.map((w) => [w.id, w]));
  const headers = [
    'provenance',
    'submission_id',
    'work_title',
    'genre',
    'word_count',
    'publisher',
    'opportunity_title',
    'status',
    'submitted_at',
    'notes',
  ];
  const rows: string[] = [headers.map(escapeCsvCell).join(',')];
  for (const sub of state.submissions) {
    const work = workMap.get(sub.workId);
    rows.push(
      [
        'SYNTHETIC_DEMO_FICTIONAL_ONLY',
        sub.id,
        work?.title ?? sub.workId,
        work?.genre ?? '',
        work !== undefined ? String(work.wordCount) : '',
        sub.publisherName,
        sub.opportunityTitle,
        sub.status,
        sub.submittedAt ?? '',
        sub.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return rows.join('\n');
}

/** Export Demo Tracker Markdown clearly stamped as fictional sandbox data. */
export function exportDemoTrackerToMarkdown(state: TrackerState, exportedAtIso: string): string {
  assertNoManuscriptInExport(state, 'demoTrackerExportMarkdown');
  const workMap = new Map(state.works.map((w) => [w.id, w]));
  const lines: string[] = [
    '# [SYNTHETIC DEMO — FICTIONAL DATA ONLY] WaveHunter Demo Submission Log',
    '',
    '> **Sandbox Disclaimer:** All publications, works, and submissions below are fictional demo fixtures. This export is isolated from real user submissions.',
    '',
    `- Exported at: ${exportedAtIso}`,
    `- Fictional works: ${state.works.length}`,
    `- Fictional submissions: ${state.submissions.length}`,
    '- Manuscript text included: false (metadata only)',
    '',
    '## Fictional Submission Timeline',
    '',
    '| Work | Genre | Words | Fictional Publisher | Status | Notes |',
    '| --- | --- | --- | --- | --- | --- |',
  ];

  for (const sub of state.submissions) {
    const work = workMap.get(sub.workId);
    lines.push(
      `| ${work?.title ?? sub.workId} | ${work?.genre ?? '—'} | ${work?.wordCount ?? '—'} | ${sub.publisherName} | ${sub.status} | ${sub.notes ?? '—'} |`,
    );
  }
  return lines.join('\n');
}
