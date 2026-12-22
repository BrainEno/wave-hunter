import { describe, expect, it } from 'vitest';
import { scanPastedRightsClauses } from './clauseMatcher';

describe('Offline Contract & Rights Clause Scanner — Comprehensive Pattern Coverage', () => {
  it('returns unknown_unverified for empty or whitespace-only text', () => {
    const empty = scanPastedRightsClauses('   \n  ');
    expect(empty.overallRisk).toBe('unknown_unverified');
    expect(empty.scannedCharCount).toBe(0);
    expect(empty.redFlags).toHaveLength(0);
    expect(empty.cautions).toHaveLength(0);
    expect(empty.friendlySignals).toHaveLength(0);
  });

  it('flags work-for-hire, all rights, perpetual exclusive, and moral rights waiver as high_caution', () => {
    const text =
      'Contributor agrees that the Work is a work made for hire, transferring all rights in perpetuity on a perpetual exclusive basis and waiving all moral rights worldwide.';
    const res = scanPastedRightsClauses(text);

    expect(res.overallRisk).toBe('high_caution');
    expect(res.redFlags.length).toBeGreaterThanOrEqual(2);
    expect(res.redFlags.some((f) => f.dimensionId === 'all_rights_or_wfh')).toBe(true);
    expect(res.redFlags.some((f) => f.dimensionId === 'perpetual_exclusive')).toBe(true);
    expect(res.redFlags.some((f) => f.dimensionId === 'moral_rights_waiver')).toBe(true);
  });

  it('identifies author-friendly First North American Serial Rights, reversion, and copyright retention', () => {
    const text =
      'Author retains copyright at all times. Publisher acquires First North American Serial Rights only, and all rights revert to the Author upon publication.';
    const res = scanPastedRightsClauses(text);

    expect(res.overallRisk).toBe('author_friendly');
    expect(res.redFlags).toHaveLength(0);
    expect(res.friendlySignals.length).toBeGreaterThanOrEqual(2);
    expect(res.friendlySignals.some((f) => f.dimensionId === 'copyright_retention')).toBe(true);
    expect(res.friendlySignals.some((f) => f.dimensionId === 'reversion_on_publication')).toBe(
      true,
    );
  });

  it('classifies audio/podcast, anthology, and translation clauses as standard_caution when no red flags appear', () => {
    const text =
      'Publisher requests non-exclusive audio podcast recording rights and anthology reprint rights for one year, plus translation rights.';
    const res = scanPastedRightsClauses(text);

    expect(res.overallRisk).toBe('standard_caution');
    expect(res.redFlags).toHaveLength(0);
    expect(res.cautions.length).toBeGreaterThanOrEqual(2);
  });

  it('recognizes explicit AI-training opt-out / no-AI-training protections', () => {
    const text =
      'Publisher will not license or use the Work for generative AI training or machine learning datasets without written author consent.';
    const res = scanPastedRightsClauses(text);

    expect(
      res.friendlySignals.some((f) => f.dimensionId === 'ai_training_clause') ||
        res.cautions.some((f) => f.dimensionId === 'ai_training_clause'),
    ).toBe(true);
  });
});
