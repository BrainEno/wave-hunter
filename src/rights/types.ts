/**
 * Domain types for WaveHunter's Literary Rights & Contract Clause Risk Analyzer.
 *
 * Strictly deterministic and evidence-grounded:
 * - Never fabricates unstated rights clauses.
 * - Explicitly distinguishes verified author-friendly terms, standard cautions,
 *   high-risk red flags, and unstated/unknown terms.
 */

export type RightsRiskLevel =
  'author_friendly' | 'standard_caution' | 'high_caution' | 'unknown_unverified';

export type RightsClauseStatus =
  'detected_friendly' | 'detected_caution' | 'detected_red_flag' | 'unstated';

export type RightsDimensionId =
  | 'copyright_retention'
  | 'first_serial_scope'
  | 'exclusivity_window'
  | 'archival_electronic'
  | 'reprint_anthology'
  | 'audio_podcast'
  | 'translation_rights'
  | 'all_rights_or_wfh'
  | 'perpetual_exclusive'
  | 'moral_rights_waiver'
  | 'ai_training_clause'
  | 'reversion_on_publication';

export interface RightsDimensionSpec {
  readonly id: RightsDimensionId;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly summaryEn: string;
  readonly summaryZh: string;
  readonly questionToAskEn: string;
  readonly questionToAskZh: string;
}

export interface RightsClauseFinding {
  readonly dimensionId: RightsDimensionId;
  readonly labelEn: string;
  readonly labelZh: string;
  readonly status: RightsClauseStatus;
  readonly matchedSnippet?: string;
  readonly sourceIds: readonly string[];
  readonly explanationEn: string;
  readonly explanationZh: string;
  readonly questionToAskEn?: string;
  readonly questionToAskZh?: string;
}

export interface RightsRiskReport {
  readonly opportunityId: string;
  readonly publisher: string;
  readonly title: string;
  readonly overallRisk: RightsRiskLevel;
  readonly copyrightRetained: 'yes' | 'no' | 'unknown';
  readonly exclusivityPeriodLabel: string | null;
  readonly hasRedFlags: boolean;
  readonly findings: readonly RightsClauseFinding[];
  readonly unstatedDimensions: readonly RightsDimensionId[];
  readonly writerSummaryEn: string;
  readonly writerSummaryZh: string;
  readonly evidenceSourceIds: readonly string[];
}

export interface RightsComparisonRow {
  readonly opportunityId: string;
  readonly publisher: string;
  readonly title: string;
  readonly overallRisk: RightsRiskLevel;
  readonly copyrightRetained: 'yes' | 'no' | 'unknown';
  readonly exclusivityPeriodLabel: string | null;
  readonly redFlagCount: number;
  readonly cautionCount: number;
  readonly friendlyCount: number;
  readonly unstatedCount: number;
}

export interface PastedClauseHit {
  readonly dimensionId: RightsDimensionId;
  readonly severity: 'red_flag' | 'caution' | 'friendly';
  readonly labelEn: string;
  readonly labelZh: string;
  readonly matchedText: string;
  readonly explanationEn: string;
  readonly explanationZh: string;
  readonly questionToAskEn: string;
  readonly questionToAskZh: string;
}

export interface PastedClauseScanResult {
  readonly overallRisk: RightsRiskLevel;
  readonly scannedCharCount: number;
  readonly redFlags: readonly PastedClauseHit[];
  readonly cautions: readonly PastedClauseHit[];
  readonly friendlySignals: readonly PastedClauseHit[];
  readonly summaryEn: string;
  readonly summaryZh: string;
}
