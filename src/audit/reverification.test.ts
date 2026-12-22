import { describe, expect, it } from 'vitest';
import { loadRealCatalog, buildRealCheckableEntries } from '../data/realCatalog';
import { evaluateEligibility, type AuthorWorkAttributes } from '../eligibility/engine';
import { scheduleSubmissions } from '../scheduler/scheduler';
import { auditCatalogIntegrity } from './catalogAuditor';
import {
  applyValidatedProposalToEntries,
  buildCatalogUpdateProposal,
  CATALOG_UPDATE_PROPOSAL_JSON_SCHEMA,
  classifyRecordReverificationStage,
  inspectOpportunityFieldStates,
  parseAndValidateUpdateProposalJson,
  serializeUpdateProposalJson,
  validateCatalogUpdateProposal,
  validateEvidenceTransition,
  validateExcerptRelevance,
  type FieldReverificationDraft,
} from './reverification';

const TEST_AUTHOR: AuthorWorkAttributes = {
  genre: 'fiction',
  language: 'en',
  wordCount: 3500,
  published: false,
  simultaneousSubmissionsAllowed: true,
  maximumFee: { amount: 5, currency: 'USD' },
  aiUse: 'none',
  rightsConstraints: [],
};

const AS_OF = '2026-12-22T12:00:00Z';

function loadRealEntries() {
  const catalogResult = loadRealCatalog();
  if (!catalogResult.ok) throw new Error('Expected real catalog to validate');
  return {
    catalog: catalogResult.value,
    entries: buildRealCheckableEntries(catalogResult.value.opportunities),
  };
}

describe('Catalog Freshness Lifecycle & Field-Level Reverification', () => {
  it('1. expired evidence cannot continue to support deterministic eligibility conclusions', () => {
    const { entries } = loadRealEntries();
    const oneStory = entries.find((e) => e.opportunity.id === 'real-one-story');
    expect(oneStory).toBeDefined();
    if (oneStory === undefined) return;

    // Evaluate far in the future so every evidence item exceeds maxEvidenceAgeDays = 30.
    const farFuture = '2029-01-01T00:00:00Z';
    const elig = evaluateEligibility({
      opportunity: oneStory.opportunity,
      author: TEST_AUTHOR,
      evidence: oneStory.eligibilityEvidence,
      asOf: farFuture,
      maxEvidenceAgeDays: 30,
    });
    expect(elig.ok).toBe(true);
    if (!elig.ok) return;

    expect(elig.value.decision).toBe('needs-manual-verification');
    expect(elig.value.rules.every((r) => r.status === 'unknown')).toBe(true);

    // Freshness inspection marks fields expired while keeping freshness distinct from verificationStatus.
    const fieldStates = inspectOpportunityFieldStates(oneStory, farFuture, 30);
    const feeState = fieldStates.find((f) => f.claimField === 'fee');
    expect(feeState?.freshness).toBe('expired');
    expect(feeState?.verificationStatus).toBe('verified');
    expect(feeState?.effectiveDeterministicState).toBe('unknown_fail_closed');
    expect(feeState?.needsReverification).toBe(true);
  });

  it('expiring_soon warns without automatically downgrading verificationStatus', () => {
    const { catalog, entries } = loadRealEntries();
    const oneStory = entries.find((e) => e.opportunity.id === 'real-one-story');
    expect(oneStory).toBeDefined();
    if (oneStory === undefined) return;

    const latestVerifiedAt = oneStory.eligibilityEvidence[0]?.verifiedAt ?? '2026-12-20T00:00:00Z';
    const twentyFiveDaysLater = new Date(
      Date.parse(latestVerifiedAt) + 25 * 86_400_000,
    ).toISOString();

    const audit = auditCatalogIntegrity({
      catalog,
      entries: [oneStory],
      asOf: twentyFiveDaysLater,
      maxEvidenceAgeDays: 30,
      expiringSoonWindowDays: 10,
    });
    expect(audit.ok).toBe(true);
    if (!audit.ok) return;
    expect(audit.value.records[0]?.freshness).toBe('expiring_soon');
    expect(audit.value.records[0]?.verificationStatus).toBe('verified');
  });

  it('2. reverifying a single field (fee) does NOT restore other fields (aiPolicy, wordCount, etc.)', () => {
    const { catalog, entries } = loadRealEntries();
    const needsReviewEntry = entries.find((e) => e.opportunity.id === 'real-shoreline-of-infinity');
    expect(needsReviewEntry).toBeDefined();
    if (needsReviewEntry === undefined) return;

    // Static record fails closed on all rules because verificationStatus is needs_review.
    const aiAuthor: AuthorWorkAttributes = {
      ...TEST_AUTHOR,
      maximumFee: { amount: 5, currency: 'GBP' },
      aiUse: 'used',
    };
    const beforeElig = evaluateEligibility({
      opportunity: needsReviewEntry.opportunity,
      author: aiAuthor,
      evidence: needsReviewEntry.eligibilityEvidence,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
    });
    expect(beforeElig.ok).toBe(true);
    if (!beforeElig.ok) return;
    expect(beforeElig.value.rules.find((r) => r.ruleId === 'fee-budget')?.status).toBe('unknown');
    expect(beforeElig.value.rules.find((r) => r.ruleId === 'ai-policy')?.status).toBe('unknown');

    // Reverify ONLY fee with fresh official HTTPS evidence.
    const feeFieldState = inspectOpportunityFieldStates(needsReviewEntry, AS_OF, 90).find(
      (f) => f.claimField === 'fee',
    );
    const action = feeFieldState?.verificationStatus === 'missing' ? 'add' : 'replace';

    const proposalResult = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: needsReviewEntry.opportunity.id,
          claimField: 'fee',
          action,
          sourceUrl: 'https://www.shorelineofinfinity.com/submissions/',
          excerpt: 'There is no fee to submit fiction to Shoreline of Infinity.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Confirmed zero reading fee on official submissions page.',
          confirmedByUser: true,
          proposedValue: { kind: 'known', amount: 0, currency: 'GBP' },
        },
      ],
    });
    expect(proposalResult.ok).toBe(true);
    if (!proposalResult.ok) return;

    const previewEntries = applyValidatedProposalToEntries(entries, proposalResult.value);
    const previewEntry = previewEntries.find(
      (e) => e.opportunity.id === needsReviewEntry.opportunity.id,
    );
    expect(previewEntry).toBeDefined();
    if (previewEntry === undefined) return;

    const afterElig = evaluateEligibility({
      opportunity: previewEntry.opportunity,
      author: aiAuthor,
      evidence: previewEntry.eligibilityEvidence,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
    });
    expect(afterElig.ok).toBe(true);
    if (!afterElig.ok) return;

    // ONLY fee-budget recovers deterministic evaluation; all other rules stay unknown!
    expect(afterElig.value.rules.find((r) => r.ruleId === 'fee-budget')?.status).toBe('pass');
    expect(afterElig.value.rules.find((r) => r.ruleId === 'ai-policy')?.status).toBe('unknown');
    expect(afterElig.value.rules.find((r) => r.ruleId === 'maximum-words')?.status).toBe('unknown');
    expect(afterElig.value.rules.find((r) => r.ruleId === 'submission-window')?.status).toBe(
      'unknown',
    );
    expect(afterElig.value.decision).toBe('needs-manual-verification');
  });

  it('3. empty excerpt cannot restore verified', () => {
    const res = validateEvidenceTransition({
      previousStatus: 'stale',
      proposedStatus: 'verified',
      action: 'replace',
      claimField: 'fee',
      sourceUrl: 'https://example.org/submissions',
      excerpt: '   ',
      sourceType: 'official_guidelines',
      verifiedAt: AS_OF,
      asOf: AS_OF,
      reason: 'Checked guidelines',
      confirmedByUser: true,
    });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.path === 'fee.excerpt')).toBe(true);
  });

  it('rejects irrelevant excerpt that does not relate to the target claimField', () => {
    expect(validateExcerptRelevance('fee', 'We love experimental short stories.')).toBe(false);
    expect(validateExcerptRelevance('fee', 'There is no fee to submit.')).toBe(true);

    const res = validateEvidenceTransition({
      previousStatus: 'stale',
      proposedStatus: 'verified',
      action: 'replace',
      claimField: 'aiPolicy',
      sourceUrl: 'https://example.org/submissions',
      excerpt: 'Send up to 5,000 words of literary fiction.',
      sourceType: 'official_guidelines',
      verifiedAt: AS_OF,
      asOf: AS_OF,
      reason: 'Unrelated excerpt',
      confirmedByUser: true,
    });
    expect(res.ok).toBe(false);
    expect(res.errors.some((e) => e.path === 'aiPolicy.excerpt')).toBe(true);
  });

  it('4. non-HTTPS URL cannot restore verified', () => {
    const httpRes = validateEvidenceTransition({
      previousStatus: 'stale',
      proposedStatus: 'verified',
      action: 'replace',
      claimField: 'fee',
      sourceUrl: 'http://insecure.example.org/submissions',
      excerpt: 'There is no fee to submit.',
      sourceType: 'official_guidelines',
      verifiedAt: AS_OF,
      asOf: AS_OF,
      reason: 'Checked HTTP page',
      confirmedByUser: true,
    });
    expect(httpRes.ok).toBe(false);
    expect(httpRes.errors.some((e) => e.path === 'fee.sourceUrl')).toBe(true);

    const jsRes = validateEvidenceTransition({
      previousStatus: 'stale',
      proposedStatus: 'verified',
      action: 'replace',
      claimField: 'fee',
      sourceUrl: 'javascript:alert(1)',
      excerpt: 'There is no fee to submit.',
      sourceType: 'official_guidelines',
      verifiedAt: AS_OF,
      asOf: AS_OF,
      reason: 'Bad scheme',
      confirmedByUser: true,
    });
    expect(jsRes.ok).toBe(false);
  });

  it('5. future timestamp fails validation', () => {
    const futureRes = validateEvidenceTransition({
      previousStatus: 'stale',
      proposedStatus: 'verified',
      action: 'replace',
      claimField: 'fee',
      sourceUrl: 'https://example.org/submissions',
      excerpt: 'Submission fee is $3 USD.',
      sourceType: 'official_guidelines',
      verifiedAt: '2027-01-01T00:00:00Z',
      asOf: AS_OF,
      reason: 'Future timestamp test',
      confirmedByUser: true,
    });
    expect(futureRes.ok).toBe(false);
    expect(futureRes.errors.some((e) => e.path === 'fee.verifiedAt')).toBe(true);
  });

  it('6. disputed record cannot transition directly to verified without conflict resolution', () => {
    const blocked = validateEvidenceTransition({
      previousStatus: 'disputed',
      proposedStatus: 'verified',
      action: 'replace',
      claimField: 'wordCount',
      sourceUrl: 'https://electricliterature.com/submit/',
      excerpt: 'Recommended Reading accepts stories between 2,000 and 10,000 words.',
      sourceType: 'official_guidelines',
      verifiedAt: AS_OF,
      asOf: AS_OF,
      reason: 'Re-checked guidelines',
      confirmedByUser: true,
    });
    expect(blocked.ok).toBe(false);
    expect(blocked.errors.some((e) => e.path === 'wordCount.conflictResolutionNote')).toBe(true);

    const allowed = validateEvidenceTransition({
      previousStatus: 'disputed',
      proposedStatus: 'verified',
      action: 'replace',
      claimField: 'wordCount',
      sourceUrl: 'https://electricliterature.com/submit/',
      excerpt: 'Recommended Reading accepts stories between 2,000 and 10,000 words.',
      sourceType: 'official_guidelines',
      verifiedAt: AS_OF,
      asOf: AS_OF,
      reason: 'Resolved word-count contradiction',
      conflictResolutionNote:
        'Publisher updated Submittable form to match the 2,000-10,000 word FAQ limit.',
      confirmedByUser: true,
    });
    expect(allowed.ok).toBe(true);
  });

  it('7. reverification proposal never mutates the static catalog and marks appliedToStaticCatalog: false', () => {
    const { catalog, entries } = loadRealEntries();
    const target = entries.find((e) => e.opportunity.id === 'real-the-sun-magazine');
    expect(target).toBeDefined();
    if (target === undefined) return;

    const beforeSnapshot = JSON.stringify(target);
    const feeFieldState = inspectOpportunityFieldStates(target, AS_OF, 90).find(
      (f) => f.claimField === 'fee',
    );
    const action = feeFieldState?.verificationStatus === 'missing' ? 'add' : 'replace';

    const proposalRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: target.opportunity.id,
          claimField: 'fee',
          action,
          sourceUrl: 'https://www.thesunmagazine.org/submit',
          excerpt: 'Online submissions carry a $2.50 reading fee; mail submissions are free.',
          sourceType: 'official_submission_page',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Verified reading fee on official submission page.',
          confirmedByUser: true,
        },
      ],
    });
    expect(proposalRes.ok).toBe(true);
    if (!proposalRes.ok) return;

    expect(proposalRes.value.appliedToStaticCatalog).toBe(false);
    expect(proposalRes.value.manuscriptTextIncluded).toBe(false);
    expect(CATALOG_UPDATE_PROPOSAL_JSON_SCHEMA.properties.appliedToStaticCatalog.const).toBe(false);

    // Apply in-memory preview and verify original static entry is completely untouched.
    const preview = applyValidatedProposalToEntries(entries, proposalRes.value);
    expect(preview).not.toBe(entries);
    expect(JSON.stringify(target)).toBe(beforeSnapshot);
  });

  it('8. invalid or forged update proposals are rejected', () => {
    const { catalog, entries } = loadRealEntries();
    const target = entries.find((e) => e.opportunity.id === 'real-one-story');
    expect(target).toBeDefined();
    if (target === undefined) return;

    const validRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: target.opportunity.id,
          claimField: 'fee',
          action: 'replace',
          sourceUrl: 'https://www.one-story.com/about/submit/',
          excerpt: 'There is no fee to submit to One Story.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Routine freshness refresh.',
          confirmedByUser: true,
        },
      ],
    });
    expect(validRes.ok).toBe(true);
    if (!validRes.ok) return;

    // Forged appliedToStaticCatalog: true
    const forgedApplied = validateCatalogUpdateProposal(
      { ...validRes.value, appliedToStaticCatalog: true },
      entries,
      AS_OF,
    );
    expect(forgedApplied.ok).toBe(false);

    // Forged previousEvidence mismatch
    const forgedPrev = validateCatalogUpdateProposal(
      {
        ...validRes.value,
        changes: [
          {
            ...validRes.value.changes[0],
            previousEvidence: {
              ...validRes.value.changes[0]!.previousEvidence,
              excerpt: 'FORGED EXCERPT',
            },
          },
        ],
      },
      entries,
      AS_OF,
    );
    expect(forgedPrev.ok).toBe(false);

    // Unconfirmed draft smuggled into proposal
    const forgedUnconfirmed = validateCatalogUpdateProposal(
      {
        ...validRes.value,
        changes: [{ ...validRes.value.changes[0], confirmedByUser: false }],
      },
      entries,
      AS_OF,
    );
    expect(forgedUnconfirmed.ok).toBe(false);

    // Forbidden manuscript text key
    const forgedPrivacy = validateCatalogUpdateProposal(
      { ...validRes.value, manuscriptText: 'secret story body' },
      entries,
      AS_OF,
    );
    expect(forgedPrivacy.ok).toBe(false);
  });

  it('9. Scheduler does not use expired fee or deadline evidence', () => {
    const { entries } = loadRealEntries();
    const oneStory = entries.find((e) => e.opportunity.id === 'real-one-story');
    expect(oneStory).toBeDefined();
    if (oneStory === undefined) return;

    const farFuture = '2029-01-01T00:00:00Z';
    const sched = scheduleSubmissions({
      work: {
        wordCount: 4000,
        simultaneousSubmissionsAllowed: true,
        budget: { amount: 10, currency: 'USD' },
      },
      opportunities: [oneStory.opportunity],
      evidence: oneStory.schedulerEvidence,
      asOf: farFuture,
      maxEvidenceAgeDays: 30,
    });
    expect(sched.ok).toBe(true);
    if (!sched.ok) return;

    expect(sched.value.scheduled).toHaveLength(0);
    expect(sched.value.unscheduled).toHaveLength(1);
    expect(sched.value.unscheduled[0]?.reason).toMatch(/No fresh verified/i);
  });

  it('10. other already-verified records are unaffected by a single-record update proposal', () => {
    const { catalog, entries } = loadRealEntries();
    const target = entries.find((e) => e.opportunity.id === 'real-shoreline-of-infinity');
    const otherVerified = entries.find((e) => e.opportunity.id === 'real-one-story');
    expect(target).toBeDefined();
    expect(otherVerified).toBeDefined();
    if (target === undefined || otherVerified === undefined) return;

    const otherBefore = JSON.stringify(otherVerified);
    const feeFieldState = inspectOpportunityFieldStates(target, AS_OF, 90).find(
      (f) => f.claimField === 'fee',
    );
    const action = feeFieldState?.verificationStatus === 'missing' ? 'add' : 'replace';

    const proposalRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: target.opportunity.id,
          claimField: 'fee',
          action,
          sourceUrl: 'https://www.shorelineofinfinity.com/submissions/',
          excerpt: 'There is no fee to submit to Shoreline of Infinity.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Updated Shoreline fee only.',
          confirmedByUser: true,
        },
      ],
    });
    expect(proposalRes.ok).toBe(true);
    if (!proposalRes.ok) return;

    const preview = applyValidatedProposalToEntries(entries, proposalRes.value);
    const otherAfter = preview.find((e) => e.opportunity.id === 'real-one-story');
    expect(otherAfter).toBe(otherVerified);
    expect(JSON.stringify(otherAfter)).toBe(otherBefore);
  });

  it('11. JSON export and import round-trip preserves field-level evidence integrity', () => {
    const { catalog, entries } = loadRealEntries();
    const target = entries.find((e) => e.opportunity.id === 'real-waxwing-literary-journal');
    expect(target).toBeDefined();
    if (target === undefined) return;

    const feeState = inspectOpportunityFieldStates(target, AS_OF, 90).find(
      (f) => f.claimField === 'fee',
    );
    const action = feeState?.verificationStatus === 'missing' ? 'add' : 'replace';

    const proposalRes = buildCatalogUpdateProposal({
      catalogKind: catalog.provenance.kind,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
      drafts: [
        {
          opportunityId: target.opportunity.id,
          claimField: 'fee',
          action,
          sourceUrl: 'https://waxwingmag.org/submit/',
          excerpt: 'Submissions to Waxwing are completely free with no reading fee.',
          sourceType: 'official_guidelines',
          verifiedAt: AS_OF,
          targetStatus: 'verified',
          reason: 'Confirmed zero submission fee on official Waxwing submit page.',
          confirmedByUser: true,
        },
      ],
    });
    expect(proposalRes.ok).toBe(true);
    if (!proposalRes.ok) return;

    const json = serializeUpdateProposalJson(proposalRes.value);
    const imported = parseAndValidateUpdateProposalJson(json, entries, AS_OF, 90);
    expect(imported.ok).toBe(true);
    if (!imported.ok) return;

    expect(imported.value).toEqual(proposalRes.value);
    expect(imported.value.changes[0]?.claimField).toBe('fee');
    expect(imported.value.changes[0]?.proposedEvidence?.excerpt).toBe(
      'Submissions to Waxwing are completely free with no reading fee.',
    );
  });

  it('keeps Reverification Draft distinct from Reverified in UI lifecycle stage classification', () => {
    const { catalog, entries } = loadRealEntries();
    const audit = auditCatalogIntegrity({
      catalog,
      entries,
      asOf: AS_OF,
      maxEvidenceAgeDays: 90,
    });
    expect(audit.ok).toBe(true);
    if (!audit.ok) return;

    const rec = audit.value.records.find((r) => r.opportunityId === 'real-shoreline-of-infinity');
    expect(rec).toBeDefined();
    if (rec === undefined) return;

    // No drafts -> needs_reverification
    expect(classifyRecordReverificationStage(rec, [], null)).toBe('needs_reverification');

    // Unconfirmed draft -> reverification_draft (NEVER reverified)
    const unconfirmedDraft: FieldReverificationDraft = {
      opportunityId: rec.opportunityId,
      claimField: 'fee',
      action: 'replace',
      sourceUrl: 'https://www.shorelineofinfinity.com/submissions/',
      excerpt: 'No fee to submit.',
      sourceType: 'official_guidelines',
      verifiedAt: AS_OF,
      targetStatus: 'verified',
      reason: 'Draft edit',
      confirmedByUser: false,
    };
    expect(classifyRecordReverificationStage(rec, [unconfirmedDraft], null)).toBe(
      'reverification_draft',
    );
  });
});
