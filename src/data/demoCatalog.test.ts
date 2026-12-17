import { describe, expect, it } from 'vitest';
import { loadDemoCatalog } from './demoCatalog';

describe('loadDemoCatalog', () => {
  it('loads and validates the synthetic demo catalog', () => {
    const result = loadDemoCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.provenance.kind).toBe('synthetic_demo');
    expect(result.value.opportunities).toHaveLength(8);
  });

  it('labels every record as synthetic demo data, never verified live', () => {
    const result = loadDemoCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    for (const opportunity of result.value.opportunities) {
      // Demo source URLs use the reserved .invalid TLD and cannot resolve.
      expect(opportunity.officialSubmissionUrl).toContain('.invalid');
      expect(opportunity.evidence.length).toBeGreaterThan(0);
    }
  });

  it('preserves unknown deadlines and fees without fabricating values', () => {
    const result = loadDemoCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const tidewater = result.value.opportunities.find((o) => o.id === 'demo-002');
    expect(tidewater?.deadline).toEqual({ kind: 'unknown' });
    expect(tidewater?.fee).toEqual({ kind: 'unknown' });
    expect(tidewater?.aiPolicy.status).toBe('unknown');
  });

  it('includes records with disputed and stale verification states', () => {
    const result = loadDemoCatalog();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const states = new Set(result.value.opportunities.map((o) => o.verificationStatus));
    expect(states.has('stale')).toBe(true);
    expect(states.has('disputed')).toBe(true);
    expect(states.has('verified')).toBe(true);
  });
});
