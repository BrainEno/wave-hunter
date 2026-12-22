/**
 * Browser-local persistence and portable JSON/CSV/Markdown serialization
 * for WaveHunter's Submission Tracker.
 */

import { assertNoManuscriptInExport, escapeCsvCell } from '../export/dossierExporter';
import {
  TRACKER_EXPORT_SCHEMA,
  TRACKER_STORAGE_KEY,
  TRACKER_STORAGE_VERSION,
  type TrackerExportPackage,
  type TrackerState,
  type TrackerStorageEnvelope,
} from './types';
import { recoverTrackerStateFromStorage, validateTrackerExportPackage } from './validation';

export const EMPTY_TRACKER_STATE: TrackerState = {
  works: [],
  submissions: [],
};

/** Load and structurally validate tracker state from localStorage. */
export function loadTrackerState(): TrackerState {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return EMPTY_TRACKER_STATE;
  }
  try {
    const rawText = window.localStorage.getItem(TRACKER_STORAGE_KEY);
    if (rawText === null || rawText.trim() === '') {
      return EMPTY_TRACKER_STATE;
    }
    const parsed: unknown = JSON.parse(rawText);
    return recoverTrackerStateFromStorage(parsed).state;
  } catch {
    return EMPTY_TRACKER_STATE;
  }
}

/** Persist tracker state into localStorage under a versioned envelope. */
export function persistTrackerState(state: TrackerState): void {
  assertNoManuscriptInExport(state, 'trackerState');
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return;
  }
  const envelope: TrackerStorageEnvelope = {
    version: TRACKER_STORAGE_VERSION,
    works: state.works,
    submissions: state.submissions,
  };
  try {
    window.localStorage.setItem(TRACKER_STORAGE_KEY, JSON.stringify(envelope));
  } catch {
    // Ignore quota or private-browsing storage errors.
  }
}

/** Build a validated portable JSON backup string (zero manuscript text). */
export function exportTrackerToJson(state: TrackerState, exportedAtIso: string): string {
  const pkg: TrackerExportPackage = {
    schema: TRACKER_EXPORT_SCHEMA,
    exportedAt: exportedAtIso,
    manuscriptTextIncluded: false,
    works: state.works,
    submissions: state.submissions,
  };
  assertNoManuscriptInExport(pkg, 'trackerExportJson');
  return JSON.stringify(pkg, null, 2);
}

/** Parse and validate a portable JSON backup string fail-closed. */
export function importTrackerFromJson(
  rawJson: string,
):
  | { readonly ok: true; readonly state: TrackerState }
  | { readonly ok: false; readonly errors: readonly string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (err) {
    return {
      ok: false,
      errors: [`Invalid JSON: ${err instanceof Error ? err.message : String(err)}`],
    };
  }
  const validated = validateTrackerExportPackage(parsed);
  if (!validated.ok) {
    return { ok: false, errors: validated.errors };
  }
  return {
    ok: true,
    state: {
      works: validated.value.works,
      submissions: validated.value.submissions,
    },
  };
}

/** Export submission log to formula-safe CSV (zero manuscript text). */
export function exportTrackerToCsv(state: TrackerState): string {
  assertNoManuscriptInExport(state, 'trackerExportCsv');
  const workMap = new Map(state.works.map((w) => [w.id, w]));
  const headers = [
    'submission_id',
    'work_title',
    'genre',
    'word_count',
    'publisher',
    'opportunity_title',
    'status',
    'submitted_at',
    'decided_at',
    'fee_paid',
    'currency',
    'rights_exclusivity_until',
    'official_url',
    'notes',
  ];

  const rows: string[] = [headers.map(escapeCsvCell).join(',')];
  for (const sub of state.submissions) {
    const work = workMap.get(sub.workId);
    rows.push(
      [
        sub.id,
        work?.title ?? sub.workId,
        work?.genre ?? '',
        work !== undefined ? String(work.wordCount) : '',
        sub.publisherName,
        sub.opportunityTitle,
        sub.status,
        sub.submittedAt ?? '',
        sub.decidedAt ?? '',
        sub.feePaidAmount !== undefined ? String(sub.feePaidAmount) : '',
        sub.feePaidCurrency ?? '',
        sub.rightsExclusivityUntil ?? '',
        sub.officialUrl ?? '',
        sub.notes ?? '',
      ]
        .map(escapeCsvCell)
        .join(','),
    );
  }
  return rows.join('\n');
}

/** Export submission log to a human-readable Markdown report. */
export function exportTrackerToMarkdown(state: TrackerState, exportedAtIso: string): string {
  assertNoManuscriptInExport(state, 'trackerExportMarkdown');
  const workMap = new Map(state.works.map((w) => [w.id, w]));
  const lines: string[] = [
    '# WaveHunter Local Submission Log',
    '',
    `- Exported at: ${exportedAtIso}`,
    `- Tracked works: ${state.works.length}`,
    `- Logged submissions: ${state.submissions.length}`,
    '- Manuscript text included: false (metadata only)',
    '',
    '## Submissions',
    '',
    '| Work | Genre | Words | Publisher | Status | Submitted | Decided | Fee |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ];

  for (const sub of state.submissions) {
    const work = workMap.get(sub.workId);
    const fee =
      sub.feePaidAmount !== undefined
        ? `${sub.feePaidCurrency ?? ''} ${sub.feePaidAmount.toFixed(2)}`.trim()
        : '—';
    lines.push(
      `| ${work?.title ?? sub.workId} | ${work?.genre ?? '—'} | ${work?.wordCount ?? '—'} | ${sub.publisherName} | ${sub.status} | ${sub.submittedAt ?? '—'} | ${sub.decidedAt ?? '—'} | ${fee} |`,
    );
  }

  return lines.join('\n');
}
