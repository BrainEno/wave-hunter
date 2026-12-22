/**
 * Types for WaveHunter's Submission Pre-Flight Checker and
 * Bilingual-Annotated English Literary Correspondence Builder.
 *
 * Strictly metadata-only: zero manuscript prose is accepted or generated.
 */

import type { Genre } from '../domain/opportunity';

export type PreflightSeverity = 'pass' | 'warn' | 'block';

export interface PreflightCheckItem {
  readonly id: string;
  readonly severity: PreflightSeverity;
  readonly category: 'eligibility' | 'conflicts' | 'rights' | 'formatting' | 'disclosure';
  readonly titleEn: string;
  readonly titleZh: string;
  readonly detailEn: string;
  readonly detailZh: string;
}

export interface PreflightReport {
  readonly opportunityId: string;
  readonly publisher: string;
  readonly workTitle: string;
  readonly readyToSubmit: boolean;
  readonly blockingCount: number;
  readonly warningCount: number;
  readonly passingCount: number;
  readonly items: readonly PreflightCheckItem[];
}

export type CorrespondenceKind =
  'cover_letter' | 'withdrawal_notice' | 'status_query' | 'rights_clarification';

export interface CorrespondenceInput {
  readonly kind: CorrespondenceKind;
  readonly authorName: string;
  readonly authorBioEn?: string;
  readonly workTitle: string;
  readonly genre: Genre;
  readonly wordCount: number;
  readonly publisherName: string;
  readonly opportunityTitle: string;
  readonly editorSalutation?: string;
  readonly isSimultaneous?: boolean;
  readonly submittedDateIso?: string;
  readonly rightsQuestionsEn?: readonly string[];
}

export interface CorrespondenceAnnotation {
  readonly sectionEn: string;
  readonly sectionZh: string;
  readonly etiquetteTipZh: string;
  readonly etiquetteTipEn: string;
}

export interface GeneratedCorrespondence {
  readonly kind: CorrespondenceKind;
  readonly subjectEn: string;
  readonly bodyEn: string;
  readonly annotations: readonly CorrespondenceAnnotation[];
  readonly manuscriptTextIncluded: false;
}
