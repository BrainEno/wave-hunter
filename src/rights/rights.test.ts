import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import type { Opportunity } from '../domain/opportunity';
import { analyzeOpportunityRights, buildRightsComparisonMatrix } from './analyzer';
import { scanPastedRightsClauses } from './clauseMatcher';
import { RIGHTS_TAXONOMY } from './taxonomy';

function getFirstRealOpportunity(): Opportunity {
  const loaded = loadRealCatalog();
  expect(loaded.ok).toBe(true);
  if (!loaded.ok) throw new Error('realCatalog failed to load');
  return loaded.value.opportunities[0]!;
}

describe('Literary Rights Taxonomy & Opportunity Rights Analyzer', () => {
  it('provides complete bilingual taxonomy metadata', () => {
    expect(RIGHTS_TAXONOMY.length).toBeGreaterThanOrEqual(12);
    for (const item of RIGHTS_TAXONOMY) {
      expect(item.labelEn.trim().length).toBeGreaterThan(0);
      expect(item.labelZh.trim().length).toBeGreaterThan(0);
      expect(item.questionToAskEn.trim().length).toBeGreaterThan(0);
      expect(item.questionToAskZh.trim().length).toBeGreaterThan(0);
    }
  });

  it('analyzes all 25 real catalog opportunities deterministically without throwing', () => {
    const loaded = loadRealCatalog();
    expect(loaded.ok).toBe(true);
    if (!loaded.ok) return;

    const matrix = buildRightsComparisonMatrix(loaded.value.opportunities);
    expect(matrix).toHaveLength(25);

    for (const opp of loaded.value.opportunities) {
      const report = analyzeOpportunityRights(opp);
      expect(report.opportunityId).toBe(opp.id);
      expect(report.writerSummaryEn.length).toBeGreaterThan(0);
      expect(report.writerSummaryZh.length).toBeGreaterThan(0);
      // Unverified records must never be rated author_friendly
      if (opp.verificationStatus !== 'verified' && !report.hasRedFlags) {
        expect(report.overallRisk).toBe('unknown_unverified');
      }
    }
  });

  it('flags red-flag clauses (all rights, perpetual exclusive, moral rights waiver) as high_caution', () => {
    const base = getFirstRealOpportunity();
    const predatory: Opportunity = {
      ...base,
      id: 'synthetic-predatory-test',
      verificationStatus: 'verified',
      rightsSummary:
        'Author hereby assigns all rights worldwide as a work made for hire, grants perpetual exclusive publication, and waives all moral rights.',
    };

    const report = analyzeOpportunityRights(predatory);
    expect(report.overallRisk).toBe('high_caution');
    expect(report.hasRedFlags).toBe(true);
    expect(report.copyrightRetained).toBe('no');
    expect(report.findings.filter((f) => f.status === 'detected_red_flag').length).toBe(3);
  });

  it('fails closed to unknown_unverified when rights text is unstated', () => {
    const base = getFirstRealOpportunity();
    const silent: Opportunity = {
      ...base,
      id: 'synthetic-silent-rights',
      rightsSummary: 'Not stated on submission page.',
      evidence: [],
    };
    const report = analyzeOpportunityRights(silent);
    expect(report.overallRisk).toBe('unknown_unverified');
    expect(report.copyrightRetained).toBe('unknown');
    expect(report.unstatedDimensions.length).toBeGreaterThan(0);
  });
});

describe('Offline Pasted Rights Clause Scanner', () => {
  it('flags red flags, cautions, and author-friendly signals accurately offline', () => {
    const empty = scanPastedRightsClauses('   ');
    expect(empty.overallRisk).toBe('unknown_unverified');
    expect(empty.scannedCharCount).toBe(0);

    const friendly = scanPastedRightsClauses(
      'We acquire First North American Serial Rights and non-exclusive online archival rights. Author retains full copyright and rights revert automatically upon publication.',
    );
    expect(friendly.overallRisk).toBe('author_friendly');
    expect(friendly.redFlags).toHaveLength(0);
    expect(friendly.friendlySignals.length).toBeGreaterThanOrEqual(3);

    const risky = scanPastedRightsClauses(
      'Publisher acquires all rights worldwide, perpetual exclusive rights, and the right to sublicense the work for AI training, plus worldwide translation rights.',
    );
    expect(risky.overallRisk).toBe('high_caution');
    expect(risky.redFlags.length).toBeGreaterThanOrEqual(3);
    expect(risky.cautions.some((c) => c.dimensionId === 'translation_rights')).toBe(true);
  });
});
