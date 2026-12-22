import { describe, expect, it } from 'vitest';
import { loadRealCatalog } from '../data/realCatalog';
import { loadDemoCatalog } from '../data/demoCatalog';
import type { TrackerState } from '../tracker/types';
import {
  exportConformanceReportJson,
  exportConformanceReportMarkdown,
  runConformanceAudit,
} from './auditRunner';

describe('Open Agentic Web Profile 0.2 Conformance & Privacy Self-Audit', () => {
  it('audits the real publisher catalog and produces a valid report with zero leaks', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const report = runConformanceAudit({
      opportunities: res.value.opportunities,
      catalogKind: 'real',
      nowIso: '2026-12-23T02:00:00Z',
    });

    expect(report.schema).toBe('wavehunter-conformance-report/v1');
    expect(report.profileVersion).toBe('0.2');
    expect(report.manuscriptTextIncluded).toBe(false);
    expect(report.checks.length).toBe(8);

    const provenance = report.checks.find((c) => c.id === 'catalog.provenance_separation');
    expect(provenance?.status).toBe('pass');

    const privacy = report.checks.find((c) => c.id === 'privacy.manuscript_isolation');
    expect(privacy?.status).toBe('pass');

    const i18n = report.checks.find((c) => c.id === 'i18n.dictionary_parity');
    expect(i18n?.status).toBe('pass');

    const byok = report.checks.find((c) => c.id === 'privacy.byok_boundary');
    expect(byok?.status).toBe('pass');
  });

  it('audits the synthetic demo catalog and flags provenance mismatch if real items leak in', () => {
    const demoRes = loadDemoCatalog();
    expect(demoRes.ok).toBe(true);
    if (!demoRes.ok) return;

    const cleanReport = runConformanceAudit({
      opportunities: demoRes.value.opportunities,
      catalogKind: 'synthetic',
      nowIso: '2026-12-23T02:00:00Z',
    });
    expect(cleanReport.checks.find((c) => c.id === 'catalog.provenance_separation')?.status).toBe(
      'pass',
    );

    const wrongKindReport = runConformanceAudit({
      opportunities: demoRes.value.opportunities,
      catalogKind: 'real',
      nowIso: '2026-12-23T02:00:00Z',
    });
    expect(
      wrongKindReport.checks.find((c) => c.id === 'catalog.provenance_separation')?.status,
    ).toBe('fail');
    expect(wrongKindReport.overallStatus).toBe('fail');
  });

  it('flags BYOK configuration as warn and detects orphan tracker submissions as fail', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const orphanState: TrackerState = {
      works: [],
      submissions: [
        {
          id: 'sub-orphan',
          workId: 'missing-work',
          opportunityId: res.value.opportunities[0]!.id,
          publisherName: res.value.opportunities[0]!.publisher,
          opportunityTitle: res.value.opportunities[0]!.title,
          status: 'submitted',
          createdAt: '2026-12-01T00:00:00Z',
          updatedAt: '2026-12-01T00:00:00Z',
        },
      ],
    };

    const report = runConformanceAudit({
      opportunities: res.value.opportunities,
      catalogKind: 'real',
      trackerState: orphanState,
      byokEndpointConfigured: true,
      nowIso: '2026-12-23T02:00:00Z',
    });

    expect(report.checks.find((c) => c.id === 'privacy.byok_boundary')?.status).toBe('warn');
    expect(report.checks.find((c) => c.id === 'tracker.hygiene_and_conflicts')?.status).toBe(
      'fail',
    );
    expect(report.overallStatus).toBe('fail');
  });

  it('exports deterministic JSON and bilingual Markdown reports', () => {
    const res = loadRealCatalog();
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    const report = runConformanceAudit({
      opportunities: res.value.opportunities,
      catalogKind: 'real',
      nowIso: '2026-12-23T02:00:00Z',
    });

    const json = exportConformanceReportJson(report);
    const parsed = JSON.parse(json) as { schema: string; manuscriptTextIncluded: boolean };
    expect(parsed.schema).toBe('wavehunter-conformance-report/v1');
    expect(parsed.manuscriptTextIncluded).toBe(false);

    const mdEn = exportConformanceReportMarkdown(report, 'en');
    expect(mdEn).toContain('Open Agentic Web Profile 0.2');
    expect(mdEn).toContain('Manuscript text included: `false`');

    const mdZh = exportConformanceReportMarkdown(report, 'zh-CN');
    expect(mdZh).toContain('WaveHunter 合规与隐私自检报告');
    expect(mdZh).toContain('稿件正文包含状态：`false`');
  });
});
