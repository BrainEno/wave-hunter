import { describe, expect, it } from 'vitest';
import { loadDemoCatalog } from './demoCatalog';
import {
  buildRealCheckableEntries,
  buildRealEligibilityEvidence,
  buildRealSchedulerEvidence,
  loadRealCatalog,
  summarizeVerificationCounts,
} from './realCatalog';
import { validateOpportunities, validateOpportunity } from '../domain/validation';
import type { AuthorWorkAttributes } from '../eligibility/engine';
import { evaluateEligibility } from '../eligibility/engine';
import { scheduleSubmissions } from '../scheduler/scheduler';
import { createRuntimeCoreActionStore, registerWaveHunterActions } from '../agent/runtimeActions';
import type { NsdeployRuntime, RuntimeActionDefinition } from '../agent/runtimeContract';

const AS_OF_DEC_2026 = '2026-12-22T07:34:00Z';

function makeAuthor(overrides: Partial<AuthorWorkAttributes> = {}): AuthorWorkAttributes {
  return {
    genre: 'fiction',
    language: 'en',
    wordCount: 5000,
    published: false,
    simultaneousSubmissionsAllowed: true,
    maximumFee: { amount: 0, currency: 'USD' },
    aiUse: 'none',
    rightsConstraints: [],
    ...overrides,
  };
}

function makeRuntime(definitions: RuntimeActionDefinition[]): NsdeployRuntime {
  const trace = Object.assign(new EventTarget(), { events: [] as readonly unknown[] });
  return {
    engine: {
      top: null,
      onConsent: null,
      requestConsent: async () => 'decline',
      resetHistory: () => undefined,
      runTurn: async () => ({ text: '', turnId: 'real-catalog-test' }),
      submitActions: async () => null,
      actions: {
        prepare: () => [],
        execute: async () => [],
      },
    },
    trace,
    actions: {
      register: (definition) => {
        definitions.push(definition);
        return `https://wave-hunter.invalid/wave_hunter#${definition.name}`;
      },
    },
  };
}

describe('loadRealCatalog', () => {
  it('loads and validates at least 20 real verified opportunities with verified_live provenance', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.provenance.kind).toBe('verified_live');
    expect(result.value.opportunities.length).toBeGreaterThanOrEqual(20);
    expect(result.value.opportunities).toHaveLength(25);
  });

  it('keeps real publisher records strictly separated from synthetic demo fixtures', () => {
    const realResult = loadRealCatalog();
    const demoResult = loadDemoCatalog();
    expect(realResult.ok).toBe(true);
    expect(demoResult.ok).toBe(true);
    if (!realResult.ok || !demoResult.ok) return;

    const demoIds = new Set(demoResult.value.opportunities.map((o) => o.id));
    for (const opportunity of realResult.value.opportunities) {
      expect(demoIds.has(opportunity.id)).toBe(false);
      expect(opportunity.id.startsWith('real-')).toBe(true);
      expect(opportunity.officialSubmissionUrl.startsWith('https://')).toBe(true);
      expect(opportunity.officialSubmissionUrl).not.toContain('.invalid');
      expect(opportunity.officialSubmissionUrl).not.toContain('example.com');
      expect(opportunity.evidence.length).toBeGreaterThan(0);
      for (const item of opportunity.evidence) {
        expect(item.sourceUrl.startsWith('https://')).toBe(true);
        expect(item.sourceUrl).not.toContain('.invalid');
        expect(
          item.sourceType === 'official_guidelines' ||
            item.sourceType === 'official_submission_page' ||
            item.sourceType === 'official_faq',
        ).toBe(true);
        expect((item.excerpt ?? '').trim().length).toBeGreaterThan(0);
        expect(Number.isNaN(Date.parse(item.retrievedAt))).toBe(false);
      }
    }
  });

  it('covers verified open submission windows and evaluates eligible manuscripts accurately', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const oneStory = result.value.opportunities.find((o) => o.id === 'real-one-story');
    expect(oneStory).toBeDefined();
    if (oneStory === undefined) return;
    expect(oneStory.status).toBe('open');
    expect(oneStory.verificationStatus).toBe('verified');

    const report = evaluateEligibility({
      opportunity: oneStory,
      author: makeAuthor({ genre: 'fiction', wordCount: 5000 }),
      evidence: buildRealEligibilityEvidence(oneStory),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(report.ok).toBe(true);
    if (!report.ok) return;
    // One Story is open until a submission cap is reached (no fixed closing date),
    // so every explicit rule passes while submission-window stays conservative `unknown`.
    expect(report.value.decision).toBe('needs-manual-verification');
    expect(report.value.rules.find((r) => r.ruleId === 'genre')?.status).toBe('pass');
    expect(report.value.rules.find((r) => r.ruleId === 'minimum-words')?.status).toBe('pass');
    expect(report.value.rules.find((r) => r.ruleId === 'maximum-words')?.status).toBe('pass');
    expect(report.value.rules.find((r) => r.ruleId === 'fee-budget')?.status).toBe('pass');
    expect(report.value.rules.find((r) => r.ruleId === 'simultaneous-submissions')?.status).toBe(
      'pass',
    );
    expect(report.value.rules.find((r) => r.ruleId === 'previously-published')?.status).toBe(
      'unknown',
    );
    expect(report.value.rules.find((r) => r.ruleId === 'submission-window')?.status).toBe(
      'unknown',
    );
  });

  it('never presents closed or expired submission windows as open', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const khoreo = result.value.opportunities.find((o) => o.id === 'real-khoreo-magazine');
    const kenyon = result.value.opportunities.find((o) => o.id === 'real-kenyon-review');
    expect(khoreo?.status).toBe('closed');
    expect(kenyon?.status).toBe('closed');
    if (khoreo === undefined || kenyon === undefined) return;

    const khoreoReport = evaluateEligibility({
      opportunity: khoreo,
      author: makeAuthor({ genre: 'speculative', wordCount: 3000 }),
      evidence: buildRealEligibilityEvidence(khoreo),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(khoreoReport.ok).toBe(true);
    if (!khoreoReport.ok) return;
    expect(khoreoReport.value.decision).toBe('ineligible');
    expect(khoreoReport.value.rules.find((r) => r.ruleId === 'submission-window')?.status).toBe(
      'fail',
    );

    const kenyonReport = evaluateEligibility({
      opportunity: kenyon,
      author: makeAuthor({ genre: 'literary', wordCount: 4000 }),
      evidence: buildRealEligibilityEvidence(kenyon),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(kenyonReport.ok).toBe(true);
    if (!kenyonReport.ok) return;
    expect(kenyonReport.value.decision).toBe('ineligible');
    expect(kenyonReport.value.rules.find((r) => r.ruleId === 'submission-window')?.status).toBe(
      'fail',
    );
  });

  it('keeps missing deadlines and unknown submission statuses unknown (never open)', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const asimovs = result.value.opportunities.find((o) => o.id === 'real-asimovs-science-fiction');
    expect(asimovs).toBeDefined();
    if (asimovs === undefined) return;
    expect(asimovs.status).toBe('unknown');
    expect(asimovs.deadline).toEqual({ kind: 'unknown' });

    const report = evaluateEligibility({
      opportunity: asimovs,
      author: makeAuthor({
        genre: 'speculative',
        wordCount: 4500,
        simultaneousSubmissionsAllowed: false,
      }),
      evidence: buildRealEligibilityEvidence(asimovs),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(report.ok).toBe(true);
    if (!report.ok) return;
    expect(report.value.decision).toBe('needs-manual-verification');
    expect(report.value.rules.find((r) => r.ruleId === 'submission-window')?.status).toBe(
      'unknown',
    );
  });

  it('keeps missing submission fees unknown instead of assuming free', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const smokelong = result.value.opportunities.find((o) => o.id === 'real-smokelong-quarterly');
    expect(smokelong).toBeDefined();
    if (smokelong === undefined) return;
    expect(smokelong.fee).toEqual({ kind: 'unknown' });

    const report = evaluateEligibility({
      opportunity: smokelong,
      author: makeAuthor({ genre: 'fiction', wordCount: 700 }),
      evidence: buildRealEligibilityEvidence(smokelong),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(report.ok).toBe(true);
    if (!report.ok) return;
    expect(report.value.decision).toBe('needs-manual-verification');
    expect(report.value.rules.find((r) => r.ruleId === 'fee-budget')?.status).toBe('unknown');
  });

  it('preserves conflicting official statements as disputed without hiding either claim', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const electricLit = result.value.opportunities.find((o) => o.id === 'real-electric-literature');
    expect(electricLit).toBeDefined();
    if (electricLit === undefined) return;
    expect(electricLit.verificationStatus).toBe('disputed');

    const eligibilityEvidence = buildRealEligibilityEvidence(electricLit);
    const wordCountClaims = eligibilityEvidence.filter((e) => e.field === 'wordCount');
    expect(wordCountClaims.length).toBeGreaterThanOrEqual(2);
    expect(wordCountClaims.every((e) => e.verificationStatus === 'disputed')).toBe(true);
  });

  it('preserves stale official pages explicitly with verificationStatus=stale', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const bcs = result.value.opportunities.find((o) => o.id === 'real-beneath-ceaseless-skies');
    expect(bcs).toBeDefined();
    if (bcs === undefined) return;
    expect(bcs.verificationStatus).toBe('stale');

    const eligibilityEvidence = buildRealEligibilityEvidence(bcs);
    expect(eligibilityEvidence.length).toBeGreaterThan(0);
    expect(eligibilityEvidence.every((e) => e.verificationStatus === 'stale')).toBe(true);
  });

  it('keeps unknown AI policies and unknown rights restrictions explicit in eligibility checks', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const guernica = result.value.opportunities.find((o) => o.id === 'real-guernica-magazine');
    expect(guernica?.aiPolicy.status).toBe('unknown');
    if (guernica === undefined) return;

    const aiReport = evaluateEligibility({
      opportunity: guernica,
      author: makeAuthor({ genre: 'fiction', wordCount: 3500, aiUse: 'used' }),
      evidence: buildRealEligibilityEvidence(guernica),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(aiReport.ok).toBe(true);
    if (!aiReport.ok) return;
    expect(aiReport.value.rules.find((r) => r.ruleId === 'ai-policy')?.status).toBe('unknown');

    const poetryMag = result.value.opportunities.find((o) => o.id === 'real-poetry-magazine');
    expect(poetryMag?.rightsSummary.toLowerCase()).toContain('unknown');
    if (poetryMag === undefined) return;

    const rightsReport = evaluateEligibility({
      opportunity: poetryMag,
      author: makeAuthor({
        genre: 'poetry',
        wordCount: 300,
        rightsConstraints: ['first-serial'],
      }),
      evidence: buildRealEligibilityEvidence(poetryMag),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(rightsReport.ok).toBe(true);
    if (!rightsReport.ok) return;
    expect(rightsReport.value.rules.find((r) => r.ruleId === 'rights-conflict')?.status).toBe(
      'unknown',
    );
  });

  it('rejects unsupported genres and out-of-range word counts deterministically', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const smokelong = result.value.opportunities.find((o) => o.id === 'real-smokelong-quarterly');
    const oneStory = result.value.opportunities.find((o) => o.id === 'real-one-story');
    expect(smokelong).toBeDefined();
    expect(oneStory).toBeDefined();
    if (smokelong === undefined || oneStory === undefined) return;

    const tooLong = evaluateEligibility({
      opportunity: smokelong,
      author: makeAuthor({ genre: 'fiction', wordCount: 2500 }),
      evidence: buildRealEligibilityEvidence(smokelong),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(tooLong.ok).toBe(true);
    if (!tooLong.ok) return;
    expect(tooLong.value.decision).toBe('ineligible');
    expect(tooLong.value.rules.find((r) => r.ruleId === 'maximum-words')?.status).toBe('fail');

    const wrongGenreAndShort = evaluateEligibility({
      opportunity: oneStory,
      author: makeAuthor({ genre: 'poetry', wordCount: 400 }),
      evidence: buildRealEligibilityEvidence(oneStory),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(wrongGenreAndShort.ok).toBe(true);
    if (!wrongGenreAndShort.ok) return;
    expect(wrongGenreAndShort.value.decision).toBe('ineligible');
    expect(wrongGenreAndShort.value.rules.find((r) => r.ruleId === 'genre')?.status).toBe('fail');
    expect(wrongGenreAndShort.value.rules.find((r) => r.ruleId === 'minimum-words')?.status).toBe(
      'fail',
    );
  });

  it('rejects incomplete records, invalid source URLs, and duplicate IDs via schema validation', () => {
    const incomplete = validateOpportunity({
      id: 'real-incomplete',
      publisher: 'Incomplete Press',
    });
    expect(incomplete.ok).toBe(false);

    const realResult = loadRealCatalog();
    expect(realResult.ok).toBe(true);
    if (!realResult.ok) return;

    const first = realResult.value.opportunities[0];
    expect(first).toBeDefined();
    if (first === undefined) return;

    const invalidUrl = validateOpportunity({
      ...first,
      officialSubmissionUrl: 'ftp://invalid.example.com/submit',
    });
    expect(invalidUrl.ok).toBe(false);

    const duplicateIds = validateOpportunities([first, { ...first }]);
    expect(duplicateIds.ok).toBe(false);
    if (!duplicateIds.ok) {
      expect(duplicateIds.errors.some((e) => e.message.toLowerCase().includes('duplicate'))).toBe(
        true,
      );
    }
  });

  it('builds conservative scheduler evidence without inventing responseTimeDays', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const entries = buildRealCheckableEntries(result.value.opportunities);
    expect(entries).toHaveLength(25);
    for (const entry of entries) {
      expect(entry.sourceKind).toBe('real_publisher');
      expect(entry.schedulerEvidence.some((e) => e.field === 'responseTimeDays')).toBe(false);
    }

    const oneStory = result.value.opportunities.find((o) => o.id === 'real-one-story');
    const khoreo = result.value.opportunities.find((o) => o.id === 'real-khoreo-magazine');
    expect(oneStory).toBeDefined();
    expect(khoreo).toBeDefined();
    if (oneStory === undefined || khoreo === undefined) return;

    const oneStoryEv = buildRealSchedulerEvidence(oneStory, buildRealEligibilityEvidence(oneStory));
    const khoreoEv = buildRealSchedulerEvidence(khoreo, buildRealEligibilityEvidence(khoreo));

    const schedule = scheduleSubmissions({
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
      work: {
        wordCount: 5000,
        simultaneousSubmissionsAllowed: true,
        budget: { amount: 10, currency: 'USD' },
      },
      opportunities: [oneStory, khoreo],
      evidence: [...oneStoryEv, ...khoreoEv],
    });
    expect(schedule.ok).toBe(true);
    if (!schedule.ok) return;
    expect(schedule.value.scheduled.map((s) => s.opportunityId)).toEqual(['real-one-story']);
    expect(schedule.value.unscheduled.map((u) => u.opportunityId)).toEqual([
      'real-khoreo-magazine',
    ]);
  });

  it('exposes all 25 real opportunities through registered WaveHunter runtime actions', async () => {
    const realResult = loadRealCatalog();
    const demoResult = loadDemoCatalog();
    expect(realResult.ok).toBe(true);
    expect(demoResult.ok).toBe(true);
    if (!realResult.ok || !demoResult.ok) return;

    const definitions: RuntimeActionDefinition[] = [];
    const store = createRuntimeCoreActionStore(demoResult.value, realResult.value);
    registerWaveHunterActions(makeRuntime(definitions), demoResult.value, store, realResult.value);

    const searchDef = definitions.find((d) => d.name === 'search_opportunities');
    const getDef = definitions.find((d) => d.name === 'get_opportunity');
    const checkDef = definitions.find((d) => d.name === 'check_eligibility');
    expect(searchDef).toBeDefined();
    expect(getDef).toBeDefined();
    expect(checkDef).toBeDefined();

    const searchResult = (await searchDef?.execute({ search: 'One Story' })) as {
      readonly ok: boolean;
      readonly value?: readonly { readonly id: string }[];
    };
    expect(searchResult.ok).toBe(true);
    expect(searchResult.value?.some((m) => m.id === 'real-one-story')).toBe(true);

    const getResult = (await getDef?.execute({ id: 'real-one-story' })) as {
      readonly ok: boolean;
      readonly value?: { readonly id: string; readonly publisher: string };
    };
    expect(getResult.ok).toBe(true);
    expect(getResult.value?.publisher).toBe('One Story');

    const checkResult = (await checkDef?.execute({
      opportunityId: 'real-one-story',
      asOf: AS_OF_DEC_2026,
      author: makeAuthor({ genre: 'fiction', wordCount: 4500 }),
    })) as { readonly ok: boolean; readonly value?: { readonly decision: string } };
    expect(checkResult.ok).toBe(true);
    expect(checkResult.value?.decision).toBe('needs-manual-verification');
  });

  it('reports accurate verification-status counts across the 25 real records', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const counts = summarizeVerificationCounts(result.value.opportunities);
    expect(counts).toEqual({
      total: 25,
      verified: 20,
      needsReview: 3,
      stale: 1,
      disputed: 1,
    });
  });

  it('never silently promotes needs_review records to verified and fails closed in eligibility & scheduler', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const needsReviewIds = [
      'real-shoreline-of-infinity',
      'real-the-sun-magazine',
      'real-waxwing-literary-journal',
    ] as const;

    for (const id of needsReviewIds) {
      const opp = result.value.opportunities.find((o) => o.id === id);
      expect(opp).toBeDefined();
      if (opp === undefined) continue;
      expect(opp.verificationStatus).toBe('needs_review');

      const eligibilityEvidence = buildRealEligibilityEvidence(opp);
      expect(eligibilityEvidence.length).toBeGreaterThan(0);
      expect(eligibilityEvidence.some((e) => e.verificationStatus === 'verified')).toBe(false);
      expect(eligibilityEvidence.every((e) => e.verificationStatus === 'needs_review')).toBe(true);

      const report = evaluateEligibility({
        opportunity: opp,
        author: makeAuthor({
          genre: opp.genres[0] ?? 'fiction',
          wordCount: 3000,
          aiUse: 'used',
          rightsConstraints: ['first-serial'],
        }),
        evidence: eligibilityEvidence,
        asOf: AS_OF_DEC_2026,
        maxEvidenceAgeDays: 90,
      });
      expect(report.ok).toBe(true);
      if (!report.ok) continue;
      expect(report.value.decision).toBe('needs-manual-verification');
      expect(report.value.rules.every((r) => r.status === 'unknown')).toBe(true);

      const schedEvidence = buildRealSchedulerEvidence(opp, eligibilityEvidence);
      expect(schedEvidence.every((e) => e.status === 'needs_review')).toBe(true);
      const schedule = scheduleSubmissions({
        asOf: AS_OF_DEC_2026,
        maxEvidenceAgeDays: 90,
        work: {
          wordCount: 3000,
          simultaneousSubmissionsAllowed: true,
          budget: { amount: 20, currency: 'USD' },
        },
        opportunities: [opp],
        evidence: schedEvidence,
      });
      expect(schedule.ok).toBe(true);
      if (!schedule.ok) continue;
      expect(schedule.value.scheduled).toHaveLength(0);
      expect(schedule.value.unscheduled.map((u) => u.opportunityId)).toEqual([id]);
    }
  });

  it('evaluates stale records conservatively as unknown in the eligibility engine', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const bcs = result.value.opportunities.find((o) => o.id === 'real-beneath-ceaseless-skies');
    expect(bcs).toBeDefined();
    if (bcs === undefined) return;

    const report = evaluateEligibility({
      opportunity: bcs,
      author: makeAuthor({ genre: 'speculative', wordCount: 5000, aiUse: 'used' }),
      evidence: buildRealEligibilityEvidence(bcs),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(report.ok).toBe(true);
    if (!report.ok) return;
    expect(report.value.decision).toBe('needs-manual-verification');
    expect(report.value.rules.every((r) => r.status === 'unknown')).toBe(true);
  });

  it('keeps disputed Electric Literature word count unknown while preserving verified unrelated rules', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const electricLit = result.value.opportunities.find((o) => o.id === 'real-electric-literature');
    expect(electricLit).toBeDefined();
    if (electricLit === undefined) return;

    const report = evaluateEligibility({
      opportunity: electricLit,
      author: makeAuthor({ genre: 'fiction', wordCount: 5000, aiUse: 'used' }),
      evidence: buildRealEligibilityEvidence(electricLit),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(report.ok).toBe(true);
    if (!report.ok) return;
    expect(report.value.rules.find((r) => r.ruleId === 'minimum-words')?.status).toBe('unknown');
    expect(report.value.rules.find((r) => r.ruleId === 'maximum-words')?.status).toBe('unknown');
    expect(report.value.rules.find((r) => r.ruleId === 'submission-window')?.status).toBe('fail');
    expect(report.value.rules.find((r) => r.ruleId === 'simultaneous-submissions')?.status).toBe(
      'pass',
    );
    expect(report.value.rules.find((r) => r.ruleId === 'previously-published')?.status).toBe(
      'pass',
    );
    expect(report.value.rules.find((r) => r.ruleId === 'ai-policy')?.status).toBe('fail');
  });

  it('normalizes structured rights evidence for explicit verified excerpts and rejects vague or incomplete excerpts', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    // Verified publisher with explicit rights excerpt -> structured rights check works (fail on conflict, pass when no conflict).
    const oneStory = result.value.opportunities.find((o) => o.id === 'real-one-story');
    expect(oneStory).toBeDefined();
    if (oneStory === undefined) return;

    const conflictReport = evaluateEligibility({
      opportunity: oneStory,
      author: makeAuthor({
        genre: 'fiction',
        wordCount: 5000,
        rightsConstraints: ['first-serial'],
      }),
      evidence: buildRealEligibilityEvidence(oneStory),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(conflictReport.ok).toBe(true);
    if (conflictReport.ok) {
      expect(conflictReport.value.rules.find((r) => r.ruleId === 'rights-conflict')?.status).toBe(
        'fail',
      );
    }

    const compatibleReport = evaluateEligibility({
      opportunity: oneStory,
      author: makeAuthor({
        genre: 'fiction',
        wordCount: 5000,
        rightsConstraints: ['audio-rights'],
      }),
      evidence: buildRealEligibilityEvidence(oneStory),
      asOf: AS_OF_DEC_2026,
      maxEvidenceAgeDays: 90,
    });
    expect(compatibleReport.ok).toBe(true);
    if (compatibleReport.ok) {
      expect(compatibleReport.value.rules.find((r) => r.ruleId === 'rights-conflict')?.status).toBe(
        'pass',
      );
    }

    // Publishers with vague, incomplete, or unstated rights excerpts must emit no rights evidence and evaluate as unknown.
    for (const id of [
      'real-apex-magazine',
      'real-khoreo-magazine',
      'real-kenyon-review',
      'real-poetry-magazine',
      'real-ploughshares',
      'real-flash-fiction-online',
    ]) {
      const opp = result.value.opportunities.find((o) => o.id === id);
      expect(opp).toBeDefined();
      if (opp === undefined) continue;
      const ev = buildRealEligibilityEvidence(opp);
      expect(ev.filter((e) => e.field === 'rights')).toHaveLength(0);
      const rep = evaluateEligibility({
        opportunity: opp,
        author: makeAuthor({
          genre: opp.genres[0] ?? 'fiction',
          wordCount: 3000,
          rightsConstraints: ['first-serial'],
        }),
        evidence: ev,
        asOf: AS_OF_DEC_2026,
        maxEvidenceAgeDays: 90,
      });
      expect(rep.ok).toBe(true);
      if (rep.ok) {
        expect(rep.value.rules.find((r) => r.ruleId === 'rights-conflict')?.status).toBe('unknown');
      }
    }
  });

  it('enforces structural integrity on every rights and language evidence item across all 25 records', () => {
    const result = loadRealCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const deadlands = result.value.opportunities.find((o) => o.id === 'real-the-deadlands');
    expect(deadlands?.previouslyPublished).toEqual({ kind: 'unknown' });

    for (const opp of result.value.opportunities) {
      const ev = buildRealEligibilityEvidence(opp);
      for (const item of ev) {
        if (item.field === 'rights') {
          expect(typeof item.value).toBe('object');
          expect(item.value).not.toBeNull();
          const val = item.value as { summary?: unknown; unavailableRights?: unknown };
          expect(typeof val.summary).toBe('string');
          expect(Array.isArray(val.unavailableRights)).toBe(true);
          expect((val.unavailableRights as unknown[]).length).toBeGreaterThan(0);
        }
        if (item.field === 'languages') {
          expect(item.excerpt.toLowerCase()).toContain('english');
        }
      }
    }
  });
});
