import { describe, expect, it } from 'vitest';
import { auditAllThemes, runDesignSystemAudit } from './editorialAudit';

describe('editorialAudit', () => {
  it('audits all three Atelier Press themes with 100% WCAG AA pass rate', () => {
    const summaries = auditAllThemes();
    expect(summaries).toHaveLength(3);
    for (const summary of summaries) {
      expect(summary.totalPairs).toBeGreaterThan(0);
      expect(summary.aaPassCount).toBe(summary.totalPairs);
      expect(summary.minRatio).toBeGreaterThanOrEqual(4.5);
    }
    const ink = summaries.find((s) => s.themeId === 'ink');
    const paper = summaries.find((s) => s.themeId === 'paper');
    expect(ink?.isDarkSurface).toBe(true);
    expect(paper?.isDarkSurface).toBe(false);
  });

  it('passes every architectural and CSP check in runDesignSystemAudit', () => {
    const audit = runDesignSystemAudit();
    expect(audit.passed).toBe(true);
    expect(audit.failCount).toBe(0);
    expect(audit.passCount).toBe(audit.checks.length);
    const cspCheck = audit.checks.find((c) => c.id === 'csp-font-stacks');
    expect(cspCheck?.severity).toBe('pass');
    const surfaceCheck = audit.checks.find((c) => c.id === 'surface-luminance-separation');
    expect(surfaceCheck?.severity).toBe('pass');
  });
});
