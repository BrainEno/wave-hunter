/**
 * Safe Wave 1 -> Local SubmissionTracker Synchronization.
 *
 * Financial & lifecycle integrity invariants:
 *   1. Logged Wave 1 entries are always created with `status: 'planned'`.
 *   2. `submittedAt` is NEVER populated for planned entries.
 *   3. `feePaidAmount` and `feePaidCurrency` are NEVER populated from estimated
 *      or catalog fees; actual money paid must only be recorded when explicitly
 *      confirmed by the writer in SubmissionTracker.
 *   4. Existing works and submissions in `trackerState` are preserved verbatim.
 */

import type { SubmissionRecord, TrackerState, TrackedWork } from '../tracker/types';
import {
  formatCampaignFeeLabel,
  type CampaignWorkProfile,
  type SubmissionCampaignPlan,
} from './campaignPlanner';

export interface Wave1TrackerSyncResult {
  readonly nextState: TrackerState;
  readonly targetWorkId: string;
  readonly addedCount: number;
  readonly skippedDuplicateCount: number;
}

export function buildWave1TrackerSync(params: {
  readonly plan: SubmissionCampaignPlan;
  readonly work: CampaignWorkProfile;
  readonly trackerState: TrackerState;
  readonly nowIso: string;
}): Wave1TrackerSyncResult {
  const { plan, work, trackerState, nowIso } = params;

  let targetWorkId = work.workId ?? '';
  let nextWorks: readonly TrackedWork[] = trackerState.works;

  if (targetWorkId === '') {
    const existingByTitle = trackerState.works.find(
      (w) => w.title.trim().toLowerCase() === work.title.trim().toLowerCase(),
    );
    if (existingByTitle !== undefined) {
      targetWorkId = existingByTitle.id;
    } else {
      targetWorkId = `work-campaign-${Date.parse(nowIso) || Date.now()}`;
      const newWork: TrackedWork = {
        id: targetWorkId,
        title: work.title.trim() || 'Untitled Work',
        genre: work.genre,
        wordCount: work.wordCount,
        language: 'en',
        previouslyPublished: work.previouslyPublished,
        aiDisclosure: work.aiDisclosure,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      nextWorks = [newWork, ...trackerState.works];
    }
  }

  const existingKeys = new Set(
    trackerState.submissions.filter((s) => s.workId === targetWorkId).map((s) => s.opportunityId),
  );

  const newSubs: SubmissionRecord[] = [];
  let skippedDuplicateCount = 0;
  const stamp = Date.parse(nowIso) || Date.now();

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
      id: `sub-campaign-${target.opportunity.id}-${stamp}-${newSubs.length}`,
      workId: targetWorkId,
      opportunityId: target.opportunity.id,
      publisherName: target.opportunity.publisher,
      opportunityTitle: target.opportunity.title,
      officialUrl: target.opportunity.officialSubmissionUrl,
      status: 'planned',
      notes: `Wave 1 Planned (Fit ${target.score.total}/100; est. fee: ${feeNote} — unpaid)`,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
  }

  if (newSubs.length === 0) {
    return {
      nextState: trackerState,
      targetWorkId,
      addedCount: 0,
      skippedDuplicateCount,
    };
  }

  return {
    nextState: {
      works: nextWorks,
      submissions: [...newSubs, ...trackerState.submissions],
    },
    targetWorkId,
    addedCount: newSubs.length,
    skippedDuplicateCount,
  };
}
