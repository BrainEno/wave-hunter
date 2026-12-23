/**
 * Safe Wave 1 -> Local SubmissionTracker Synchronization.
 *
 * Financial, referential & determinism invariants:
 *   1. Logged Wave 1 entries are always created with `status: 'planned'`.
 *   2. `submittedAt`, `feePaidAmount`, and `feePaidCurrency` are NEVER populated
 *      for planned entries.
 *   3. `nowIso` MUST be a valid parseable ISO-8601 timestamp; this pure function
 *      never falls back to `Date.now()`.
 *   4. If `work.workId` is provided, it MUST reference an existing `TrackedWork`
 *      in `trackerState.works`; otherwise sync fails closed with an explicit error
 *      so orphan `SubmissionRecord` entries are never created.
 *   5. Existing works and submissions in `trackerState` are preserved verbatim
 *      and repeated syncs are idempotent.
 */

import type { SubmissionRecord, TrackerState, TrackedWork } from '../tracker/types';
import {
  formatCampaignFeeLabel,
  type CampaignWorkProfile,
  type SubmissionCampaignPlan,
} from './campaignPlanner';

export type Wave1TrackerSyncResult =
  | {
      readonly ok: true;
      readonly nextState: TrackerState;
      readonly targetWorkId: string;
      readonly addedCount: number;
      readonly skippedDuplicateCount: number;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

export function buildWave1TrackerSync(params: {
  readonly plan: SubmissionCampaignPlan;
  readonly work: CampaignWorkProfile;
  readonly trackerState: TrackerState;
  readonly nowIso: string;
}): Wave1TrackerSyncResult {
  const { plan, work, trackerState, nowIso } = params;

  const trimmedNow = nowIso.trim();
  const parsedNowMs = trimmedNow !== '' ? Date.parse(trimmedNow) : Number.NaN;
  if (Number.isNaN(parsedNowMs)) {
    return {
      ok: false,
      error: `Invalid nowIso timestamp "${nowIso}": expected a valid ISO-8601 date string.`,
    };
  }

  let targetWorkId = '';
  let nextWorks: readonly TrackedWork[] = trackerState.works;

  if (work.workId !== undefined && work.workId.trim() !== '') {
    const requestedId = work.workId.trim();
    const existingWork = trackerState.works.find((w) => w.id === requestedId);
    if (existingWork === undefined) {
      return {
        ok: false,
        error: `Referenced workId "${requestedId}" does not exist in trackerState.works; refusing to create orphan submission records.`,
      };
    }
    targetWorkId = existingWork.id;
  } else {
    const normalizedTitle = (work.title.trim() || 'Untitled Work').toLowerCase();
    const existingByTitle = trackerState.works.find(
      (w) => w.title.trim().toLowerCase() === normalizedTitle,
    );
    if (existingByTitle !== undefined) {
      targetWorkId = existingByTitle.id;
    } else {
      targetWorkId = `work-campaign-${parsedNowMs}`;
      const newWork: TrackedWork = {
        id: targetWorkId,
        title: work.title.trim() || 'Untitled Work',
        genre: work.genre,
        wordCount: work.wordCount,
        language: 'en',
        previouslyPublished: work.previouslyPublished,
        aiDisclosure: work.aiDisclosure,
        createdAt: trimmedNow,
        updatedAt: trimmedNow,
      };
      nextWorks = [newWork, ...trackerState.works];
    }
  }

  const existingKeys = new Set(
    trackerState.submissions.filter((s) => s.workId === targetWorkId).map((s) => s.opportunityId),
  );

  const newSubs: SubmissionRecord[] = [];
  let skippedDuplicateCount = 0;

  for (const target of plan.wave1) {
    if (existingKeys.has(target.opportunity.id)) {
      skippedDuplicateCount += 1;
      continue;
    }
    existingKeys.add(target.opportunity.id);
    const feeNote = formatCampaignFeeLabel(target.feeAssessment);
    // Intentionally omit `submittedAt`, `feePaidAmount`, and `feePaidCurrency`:
    // planned campaign targets have neither been submitted nor paid yet.
    newSubs.push({
      id: `sub-campaign-${target.opportunity.id}-${parsedNowMs}-${newSubs.length}`,
      workId: targetWorkId,
      opportunityId: target.opportunity.id,
      publisherName: target.opportunity.publisher,
      opportunityTitle: target.opportunity.title,
      officialUrl: target.opportunity.officialSubmissionUrl,
      status: 'planned',
      notes: `Wave 1 Planned (Fit ${target.score.total}/100; est. fee: ${feeNote} — unpaid)`,
      createdAt: trimmedNow,
      updatedAt: trimmedNow,
    });
  }

  if (newSubs.length === 0) {
    return {
      ok: true,
      nextState: trackerState,
      targetWorkId,
      addedCount: 0,
      skippedDuplicateCount,
    };
  }

  return {
    ok: true,
    nextState: {
      works: nextWorks,
      submissions: [...newSubs, ...trackerState.submissions],
    },
    targetWorkId,
    addedCount: newSubs.length,
    skippedDuplicateCount,
  };
}
