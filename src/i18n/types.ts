/**
 * Core internationalization and Agent-powered literary translation types.
 *
 * WaveHunter separates:
 * 1. Deterministic UI chrome localization (`en` | `zh-CN`),
 * 2. Curated built-in Simplified Chinese literary glosses (offline, instant),
 * 3. User-Agent-generated verified translations (`wavehunter-opportunity-translation/v1`)
 *    that never mutate canonical English facts or leak manuscript text.
 */

export type Locale = 'en' | 'zh-CN';

export type TranslationSourceKind = 'curated_builtin' | 'user_agent' | 'original_en';

export interface OpportunityTranslationEntry {
  readonly opportunityId: string;
  readonly locale: 'zh-CN';
  readonly title: string;
  readonly submissionRequirementsSummary: string;
  readonly rightsSummary: string;
  readonly aiPolicySummary?: string;
  readonly evidenceExcerpts: Readonly<Record<string, string>>;
  readonly sourceKind: 'curated_builtin' | 'user_agent';
  readonly translatorAgent: string;
  readonly translatedAt: string;
  /** Deterministic fingerprint of canonical English fields for staleness checks. */
  readonly sourceFingerprint?: string;
}

export interface OpportunityTranslationPackage {
  readonly schema: 'wavehunter-opportunity-translation/v1';
  readonly opportunityId: string;
  readonly locale: 'zh-CN';
  readonly sourceUrl: string;
  readonly sourceFingerprint: string;
  readonly translatorAgent: string;
  readonly translatedAt: string;
  readonly manuscriptTextIncluded: false;
  readonly translation: {
    readonly title: string;
    readonly submissionRequirementsSummary: string;
    readonly rightsSummary: string;
    readonly aiPolicySummary?: string;
    readonly evidenceExcerpts: Readonly<Record<string, string>>;
  };
}

export interface LocalizedOpportunityView {
  readonly title: string;
  readonly submissionRequirementsSummary: string;
  readonly rightsSummary: string;
  readonly aiPolicySummary?: string;
  readonly evidenceExcerpts: Readonly<Record<string, string>>;
  readonly sourceKind: TranslationSourceKind;
  readonly translatorAgent?: string;
  readonly translatedAt?: string;
  readonly isStale: boolean;
  /** Present when a saved User-Agent translation was skipped because its sourceFingerprint did not match. */
  readonly staleUserAgent?: {
    readonly translatorAgent: string;
    readonly translatedAt: string;
  };
}
