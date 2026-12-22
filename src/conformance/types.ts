/**
 * Domain types for WaveHunter's Open Agentic Web Profile 0.2
 * Conformance & Privacy Self-Audit Engine.
 *
 * All checks run 100% locally in the browser or unit-test environment without
 * network calls or manuscript text access.
 */

export type ConformanceCategory =
  'protocol_profile' | 'catalog_integrity' | 'privacy_boundary' | 'tracker_hygiene' | 'i18n_parity';

export type ConformanceStatus = 'pass' | 'warn' | 'fail';

export interface ConformanceCheckItem {
  readonly id: string;
  readonly category: ConformanceCategory;
  readonly status: ConformanceStatus;
  readonly titleEn: string;
  readonly titleZh: string;
  readonly detailEn: string;
  readonly detailZh: string;
  readonly metric?: string;
}

export interface ConformanceSummaryCounts {
  readonly total: number;
  readonly pass: number;
  readonly warn: number;
  readonly fail: number;
  readonly scorePercent: number;
}

export interface ConformanceReport {
  readonly schema: 'wavehunter-conformance-report/v1';
  readonly generatedAt: string;
  readonly profileVersion: '0.2';
  readonly manuscriptTextIncluded: false;
  readonly catalogKind: 'real' | 'synthetic';
  readonly overallStatus: ConformanceStatus;
  readonly counts: ConformanceSummaryCounts;
  readonly checks: readonly ConformanceCheckItem[];
}
