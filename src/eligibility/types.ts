/**
 * Type contracts for the deterministic submission-eligibility engine.
 *
 * The engine is pure TypeScript: it never uses an LLM to decide whether a
 * work satisfies a submission opportunity. Every rule outcome is computed by
 * explicit code and is one of exactly three states — pass, fail, or unknown.
 * No admission probability, no literary-quality score, and no model-generated
 * text is ever produced; the engine only reports facts derived from the
 * validated opportunity record, the author's stated attributes, and the
 * supporting source evidence.
 *
 * The engine never receives manuscript text. Eligibility is determined from
 * structural attributes only.
 */

import type { Genre, Opportunity } from '../domain/opportunity';

/** The three and only three rule states. */
export type RuleStatus = 'pass' | 'fail' | 'unknown';

/** Freshness of the evidence backing a rule's fact. */
export type EvidenceFreshness = 'fresh' | 'stale' | 'unknown' | 'not_applicable';

/** Whether a conclusion came from an explicit rule or a conservative assumption. */
export type RuleBasis = 'rule' | 'conservative_assumption';

/**
 * Author-provided attributes about the work. These are self-reported facts,
 * not manuscript content. The engine uses them to evaluate the opportunity's
 * rules; it never receives the manuscript itself.
 */
export interface AuthorAttributes {
  /** Genre of the work. */
  readonly genre: Genre;
  /** Language of the work (e.g. "en"). */
  readonly language: string;
  /** Word count of the work. */
  readonly wordCount: number;
  /** Whether the work has been previously published. */
  readonly previouslyPublished: boolean;
  /** Whether the author intends to submit to multiple markets simultaneously. */
  readonly allowsSimultaneousSubmission: boolean;
  /** Maximum submission fee the author is willing to pay. */
  readonly maxFee: number;
  /**
   * Whether the work involves AI use (so the AI-policy rule is applicable).
   * When false, the AI-policy rule is omitted from the report.
   */
  readonly aiPolicyConcerned: boolean;
  /**
   * Whether the author has a rights/exclusivity constraint that could conflict
   * with an opportunity's terms. When absent/false, the rights rule is omitted.
   */
  readonly rightsExclusive?: boolean;
}

/** Input to the eligibility engine: a validated opportunity plus author facts. */
export interface EligibilityInput {
  readonly opportunity: Opportunity;
  readonly author: AuthorAttributes;
}

/** Options that make the engine deterministic and independently testable. */
export interface EligibilityOptions {
  /** ISO 8601 instant used as "now" for window-open checks. */
  readonly now: string;
}

/** A resolved piece of evidence for a claim field, with its freshness. */
export interface ResolvedEvidence {
  readonly sourceUrl: string;
  readonly excerpt: string | undefined;
  readonly verifiedAt: string;
  readonly freshness: EvidenceFreshness;
}

/** The result of evaluating a single eligibility rule. */
export interface RuleResult {
  /** Stable rule identifier. */
  readonly ruleId: string;
  /** The only three possible outcomes. */
  readonly status: RuleStatus;
  /** Human-readable explanation of the conclusion. */
  readonly explanation: string;
  /** The input values the rule considered. */
  readonly inputValues: Readonly<Record<string, unknown>>;
  /** Official source URL backing the fact, when applicable. */
  readonly sourceUrl: string | undefined;
  /** Short verbatim excerpt from the source, when available. */
  readonly excerpt: string | undefined;
  /** ISO 8601 instant when the evidence was verified. */
  readonly verifiedAt: string | undefined;
  /** Freshness of the backing evidence. */
  readonly evidenceFreshness: EvidenceFreshness;
  /** Whether the conclusion is from an explicit rule or a conservative assumption. */
  readonly basis: RuleBasis;
}

/** Aggregated overall outcome. */
export type OverallResult = 'eligible' | 'not_eligible' | 'needs_review';

/** A complete eligibility report. */
export interface EligibilityReport {
  readonly overall: OverallResult;
  readonly rules: readonly RuleResult[];
  /** Short summary of the aggregate decision. */
  readonly summary: string;
}
