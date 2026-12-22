/**
 * Catalog Freshness Lifecycle, Field-Level Evidence Reverification, and Safe
 * Catalog Update Proposal engine.
 *
 * Keeps Freshness (`fresh | expiring_soon | expired | future_invalid`) strictly
 * separate from Verification Status (`verified | needs_review | stale | disputed`),
 * enforces conservative fail-closed transitions, validates field-level official
 * evidence (HTTPS URL, non-empty field-relevant excerpt, non-future ISO 8601
 * timestamp), and produces immutable, reviewable JSON update proposals that
 * never mutate the static catalog automatically.
 */

import type {
  Opportunity,
  OpportunityCatalog,
  SourceEvidence,
  SourceType,
  VerificationStatus,
} from '../domain/opportunity';
import {
  AI_POLICY_STATUSES,
  GENRES,
  OPPORTUNITY_STATUSES,
  SIMULTANEOUS_SUBMISSION_POLICIES,
  SOURCE_TYPES,
  VERIFICATION_STATUSES,
} from '../domain/opportunity';
import {
  isIsoInstant,
  isStrictHttpsUrl,
  validateOpportunityFieldValue,
} from '../domain/validation';
import type { BatchCheckableEntry } from '../batch/batchEvaluator';
import type { EligibilityEvidence } from '../eligibility/engine';
import type { ScheduleEvidenceField, SchedulerEvidence } from '../scheduler/scheduler';
import { normalizeRealRightsValue } from '../data/realCatalog';
import { assertNoManuscriptInExport } from '../export/dossierExporter';
import type { AuditError, FreshnessBucket, OpportunityAuditRecord } from './catalogAuditor';

export const REVERIFIABLE_CLAIM_FIELDS = [
  'status',
  'deadline',
  'wordCount',
  'fee',
  'simultaneousSubmissions',
  'previouslyPublished',
  'aiPolicy',
  'rights',
  'genres',
  'languages',
] as const;

export type ReverifiableClaimField = (typeof REVERIFIABLE_CLAIM_FIELDS)[number];

export const PROPOSAL_ACTIONS = ['add', 'replace', 'revoke'] as const;
export type ProposalAction = (typeof PROPOSAL_ACTIONS)[number];

export type ReverificationUiStage =
  'up_to_date' | 'needs_reverification' | 'reverification_draft' | 'reverified';

export interface FieldEvidenceSnapshot {
  readonly value: unknown;
  readonly sourceUrl: string | null;
  readonly excerpt: string | null;
  readonly retrievedAt: string | null;
  readonly verifiedAt: string | null;
  readonly sourceType: SourceType | null;
  readonly verificationStatus: VerificationStatus | 'missing';
}

export interface OpportunityFieldAuditState {
  readonly opportunityId: string;
  readonly claimField: ReverifiableClaimField;
  readonly currentValue: unknown;
  readonly verificationStatus: VerificationStatus | 'missing';
  readonly freshness: FreshnessBucket;
  readonly ageDays: number | null;
  readonly sourceUrl: string | null;
  readonly excerpt: string | null;
  readonly retrievedAt: string | null;
  readonly verifiedAt: string | null;
  readonly sourceType: SourceType | null;
  readonly evidenceCount: number;
  readonly effectiveDeterministicState: 'usable' | 'unknown_fail_closed';
  readonly needsReverification: boolean;
  readonly snapshot: FieldEvidenceSnapshot;
}

export interface FieldReverificationDraft {
  readonly opportunityId: string;
  readonly claimField: ReverifiableClaimField;
  readonly action: ProposalAction;
  readonly sourceUrl: string;
  readonly excerpt: string;
  readonly sourceType: SourceType;
  readonly verifiedAt: string;
  readonly targetStatus: VerificationStatus;
  readonly reason: string;
  readonly conflictResolutionNote?: string | undefined;
  readonly confirmedByUser: boolean;
  /** Optional updated value when resolving unknown/disputed fields. */
  readonly proposedValue?: unknown;
}

export interface FieldUpdateProposalItem {
  readonly opportunityId: string;
  readonly claimField: ReverifiableClaimField;
  readonly action: ProposalAction;
  readonly previousEvidence: FieldEvidenceSnapshot;
  readonly proposedEvidence: FieldEvidenceSnapshot | null;
  readonly previousStatus: VerificationStatus | 'missing';
  readonly proposedStatus: VerificationStatus;
  readonly verifiedAt: string;
  readonly reason: string;
  readonly conflictResolutionNote?: string;
  readonly confirmedByUser: true;
}

export interface CatalogUpdateProposal {
  readonly schema: 'wavehunter-catalog-update-proposal/v1';
  readonly proposalId: string;
  readonly catalogKind: OpportunityCatalog['provenance']['kind'];
  readonly createdAt: string;
  readonly asOf: string;
  readonly appliedToStaticCatalog: false;
  readonly manuscriptTextIncluded: false;
  readonly changes: readonly FieldUpdateProposalItem[];
}

export type ProposalValidationResult =
  | { readonly ok: true; readonly value: CatalogUpdateProposal }
  | { readonly ok: false; readonly errors: readonly AuditError[] };

export interface TransitionValidationInput {
  readonly previousStatus: VerificationStatus | 'missing';
  readonly proposedStatus: VerificationStatus;
  readonly action: ProposalAction;
  readonly claimField: ReverifiableClaimField;
  readonly sourceUrl: string;
  readonly excerpt: string;
  readonly sourceType: SourceType;
  readonly verifiedAt: string;
  readonly asOf: string;
  readonly reason: string;
  readonly conflictResolutionNote?: string | undefined;
  readonly confirmedByUser: boolean;
}

export interface TransitionValidationResult {
  readonly ok: boolean;
  readonly errors: readonly AuditError[];
}

/**
 * Declarative JSON Schema (Draft 2020-12) for WaveHunter Catalog Update
 * Proposals. Strictly enforces nested evidence snapshot structures, action
 * consistency (`add` / `replace` / `revoke`), HTTPS URLs, ISO 8601 timestamps,
 * immutability (`appliedToStaticCatalog: false`), and local-only manuscript
 * privacy (`manuscriptTextIncluded: false`, `additionalProperties: false`).
 */
export const CATALOG_UPDATE_PROPOSAL_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'WaveHunter Catalog Update Proposal',
  type: 'object',
  additionalProperties: false,
  required: [
    'schema',
    'proposalId',
    'catalogKind',
    'createdAt',
    'asOf',
    'appliedToStaticCatalog',
    'manuscriptTextIncluded',
    'changes',
  ],
  $defs: {
    isoInstant: {
      type: 'string',
      pattern:
        '^\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|02-(0[1-9]|1\\d|2[0-9]))T([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(\\.\\d{1,3})?(Z|[+-]([01]\\d|2[0-3]):[0-5]\\d)$',
    },
    httpsUrl: {
      type: 'string',
      pattern:
        '^https://([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+)(?::\\d{1,5})?(?:/[^\\s]*)?$',
    },
    statusValue: {
      type: 'string',
      enum: [...OPPORTUNITY_STATUSES],
    },
    deadlineValue: {
      oneOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: ['kind'],
          properties: {
            kind: { const: 'unknown' },
          },
        },
        {
          type: 'object',
          additionalProperties: false,
          required: ['kind', 'at', 'timezone'],
          properties: {
            kind: { const: 'known' },
            at: { $ref: '#/$defs/isoInstant' },
            timezone: { type: 'string', minLength: 1 },
          },
        },
      ],
    },
    wordCountValue: {
      oneOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: ['kind'],
          properties: {
            kind: { const: 'unknown' },
          },
        },
        {
          type: 'object',
          additionalProperties: false,
          required: ['kind', 'min', 'max'],
          properties: {
            kind: { const: 'known' },
            min: { anyOf: [{ type: 'number', minimum: 0 }, { type: 'null' }] },
            max: { anyOf: [{ type: 'number', minimum: 0 }, { type: 'null' }] },
          },
        },
      ],
    },
    feeValue: {
      oneOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: ['kind'],
          properties: {
            kind: { const: 'unknown' },
          },
        },
        {
          type: 'object',
          additionalProperties: false,
          required: ['kind', 'amount', 'currency'],
          properties: {
            kind: { const: 'known' },
            amount: { type: 'number', minimum: 0 },
            currency: { type: 'string', pattern: '^[A-Z]{3}$' },
          },
        },
      ],
    },
    simultaneousSubmissionsValue: {
      type: 'string',
      enum: [...SIMULTANEOUS_SUBMISSION_POLICIES],
    },
    previouslyPublishedValue: {
      oneOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: ['kind'],
          properties: {
            kind: { const: 'unknown' },
          },
        },
        {
          type: 'object',
          additionalProperties: false,
          required: ['kind', 'value'],
          properties: {
            kind: { const: 'known' },
            value: { type: 'boolean' },
          },
        },
      ],
    },
    aiPolicyValue: {
      type: 'object',
      additionalProperties: false,
      required: ['status'],
      properties: {
        status: { type: 'string', enum: [...AI_POLICY_STATUSES] },
        summary: { type: 'string', minLength: 1 },
        sourceUrl: { $ref: '#/$defs/httpsUrl' },
      },
      allOf: [
        {
          if: { properties: { status: { enum: ['allowed', 'disallowed', 'conditional'] } } },
          then: {
            required: ['sourceUrl'],
            properties: {
              sourceUrl: { $ref: '#/$defs/httpsUrl' },
            },
          },
        },
      ],
    },
    rightsStructuredValue: {
      type: 'object',
      additionalProperties: false,
      required: ['summary', 'unavailableRights'],
      properties: {
        summary: { type: 'string', minLength: 1 },
        unavailableRights: {
          type: 'array',
          minItems: 1,
          items: { type: 'string', minLength: 1 },
        },
      },
    },
    rightsPreviousValue: {
      oneOf: [{ $ref: '#/$defs/rightsStructuredValue' }, { type: 'string', minLength: 1 }],
    },
    genresValue: {
      type: 'array',
      minItems: 1,
      items: { type: 'string', enum: [...GENRES] },
    },
    languagesValue: {
      type: 'array',
      minItems: 1,
      items: { type: 'string', minLength: 1 },
    },
    anyPreviousFieldValue: {
      anyOf: [
        { $ref: '#/$defs/statusValue' },
        { $ref: '#/$defs/deadlineValue' },
        { $ref: '#/$defs/wordCountValue' },
        { $ref: '#/$defs/feeValue' },
        { $ref: '#/$defs/simultaneousSubmissionsValue' },
        { $ref: '#/$defs/previouslyPublishedValue' },
        { $ref: '#/$defs/aiPolicyValue' },
        { $ref: '#/$defs/rightsPreviousValue' },
        { $ref: '#/$defs/genresValue' },
        { $ref: '#/$defs/languagesValue' },
      ],
    },
    anyProposedFieldValue: {
      anyOf: [
        { $ref: '#/$defs/statusValue' },
        { $ref: '#/$defs/deadlineValue' },
        { $ref: '#/$defs/wordCountValue' },
        { $ref: '#/$defs/feeValue' },
        { $ref: '#/$defs/simultaneousSubmissionsValue' },
        { $ref: '#/$defs/previouslyPublishedValue' },
        { $ref: '#/$defs/aiPolicyValue' },
        { $ref: '#/$defs/rightsStructuredValue' },
        { $ref: '#/$defs/genresValue' },
        { $ref: '#/$defs/languagesValue' },
      ],
    },
    missingEvidenceSnapshot: {
      type: 'object',
      additionalProperties: false,
      required: [
        'value',
        'sourceUrl',
        'excerpt',
        'retrievedAt',
        'verifiedAt',
        'sourceType',
        'verificationStatus',
      ],
      properties: {
        value: { $ref: '#/$defs/anyPreviousFieldValue' },
        sourceUrl: { type: 'null' },
        excerpt: { type: 'null' },
        retrievedAt: { type: 'null' },
        verifiedAt: { type: 'null' },
        sourceType: { type: 'null' },
        verificationStatus: { const: 'missing' },
      },
    },
    presentEvidenceSnapshot: {
      type: 'object',
      additionalProperties: false,
      required: [
        'value',
        'sourceUrl',
        'excerpt',
        'retrievedAt',
        'verifiedAt',
        'sourceType',
        'verificationStatus',
      ],
      properties: {
        value: { $ref: '#/$defs/anyPreviousFieldValue' },
        sourceUrl: { anyOf: [{ $ref: '#/$defs/httpsUrl' }, { type: 'null' }] },
        excerpt: {
          anyOf: [{ type: 'string', minLength: 1, maxLength: 500 }, { type: 'null' }],
        },
        retrievedAt: { anyOf: [{ $ref: '#/$defs/isoInstant' }, { type: 'null' }] },
        verifiedAt: { anyOf: [{ $ref: '#/$defs/isoInstant' }, { type: 'null' }] },
        sourceType: {
          anyOf: [{ type: 'string', enum: [...SOURCE_TYPES] }, { type: 'null' }],
        },
        verificationStatus: { type: 'string', enum: [...VERIFICATION_STATUSES] },
      },
    },
    proposedEvidenceSnapshot: {
      type: 'object',
      additionalProperties: false,
      required: [
        'value',
        'sourceUrl',
        'excerpt',
        'retrievedAt',
        'verifiedAt',
        'sourceType',
        'verificationStatus',
      ],
      properties: {
        value: { $ref: '#/$defs/anyProposedFieldValue' },
        sourceUrl: { $ref: '#/$defs/httpsUrl' },
        excerpt: { type: 'string', minLength: 1, maxLength: 500 },
        retrievedAt: { $ref: '#/$defs/isoInstant' },
        verifiedAt: { $ref: '#/$defs/isoInstant' },
        sourceType: { type: 'string', enum: [...SOURCE_TYPES] },
        verificationStatus: { type: 'string', enum: [...VERIFICATION_STATUSES] },
      },
    },
  },
  properties: {
    schema: { const: 'wavehunter-catalog-update-proposal/v1' },
    proposalId: { type: 'string', minLength: 1 },
    catalogKind: { type: 'string', enum: ['verified_live', 'synthetic_demo'] },
    createdAt: { $ref: '#/$defs/isoInstant' },
    asOf: { $ref: '#/$defs/isoInstant' },
    appliedToStaticCatalog: { const: false },
    manuscriptTextIncluded: { const: false },
    changes: {
      type: 'array',
      minItems: 1,
      items: {
        type: 'object',
        additionalProperties: false,
        required: [
          'opportunityId',
          'claimField',
          'action',
          'previousEvidence',
          'proposedEvidence',
          'previousStatus',
          'proposedStatus',
          'verifiedAt',
          'reason',
          'confirmedByUser',
        ],
        properties: {
          opportunityId: { type: 'string', minLength: 1 },
          claimField: { type: 'string', enum: [...REVERIFIABLE_CLAIM_FIELDS] },
          action: { type: 'string', enum: [...PROPOSAL_ACTIONS] },
          previousEvidence: {
            oneOf: [
              { $ref: '#/$defs/missingEvidenceSnapshot' },
              { $ref: '#/$defs/presentEvidenceSnapshot' },
            ],
          },
          proposedEvidence: {
            oneOf: [{ $ref: '#/$defs/proposedEvidenceSnapshot' }, { type: 'null' }],
          },
          previousStatus: { type: 'string', enum: [...VERIFICATION_STATUSES, 'missing'] },
          proposedStatus: { type: 'string', enum: [...VERIFICATION_STATUSES] },
          verifiedAt: { $ref: '#/$defs/isoInstant' },
          reason: { type: 'string', minLength: 1 },
          conflictResolutionNote: { type: 'string', minLength: 1 },
          confirmedByUser: { const: true },
        },
        allOf: [
          {
            if: { properties: { action: { const: 'add' } } },
            then: {
              properties: {
                previousStatus: { const: 'missing' },
                previousEvidence: { $ref: '#/$defs/missingEvidenceSnapshot' },
                proposedEvidence: { $ref: '#/$defs/proposedEvidenceSnapshot' },
              },
            },
          },
          {
            if: { properties: { action: { const: 'replace' } } },
            then: {
              properties: {
                previousStatus: { enum: [...VERIFICATION_STATUSES] },
                previousEvidence: { $ref: '#/$defs/presentEvidenceSnapshot' },
                proposedEvidence: { $ref: '#/$defs/proposedEvidenceSnapshot' },
              },
            },
          },
          {
            if: { properties: { action: { const: 'revoke' } } },
            then: {
              properties: {
                proposedEvidence: { type: 'null' },
                proposedStatus: { enum: ['needs_review', 'stale', 'disputed'] },
              },
            },
          },
          {
            if: { properties: { proposedStatus: { const: 'verified' } } },
            then: {
              properties: {
                action: { enum: ['add', 'replace'] },
                proposedEvidence: {
                  type: 'object',
                  properties: {
                    sourceUrl: { $ref: '#/$defs/httpsUrl' },
                    excerpt: { type: 'string', minLength: 1, maxLength: 500 },
                    sourceType: {
                      enum: ['official_guidelines', 'official_faq', 'official_submission_page'],
                    },
                    verificationStatus: { const: 'verified' },
                  },
                },
              },
            },
          },
          {
            if: {
              properties: {
                previousStatus: { const: 'disputed' },
                proposedStatus: { const: 'verified' },
              },
            },
            then: {
              required: ['conflictResolutionNote'],
              properties: {
                conflictResolutionNote: { type: 'string', minLength: 10 },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'status' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/statusValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/statusValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'deadline' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/deadlineValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/deadlineValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'wordCount' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/wordCountValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/wordCountValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'fee' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/feeValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/feeValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'simultaneousSubmissions' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/simultaneousSubmissionsValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/simultaneousSubmissionsValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'previouslyPublished' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/previouslyPublishedValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/previouslyPublishedValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'aiPolicy' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/aiPolicyValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/aiPolicyValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'rights' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/rightsPreviousValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/rightsStructuredValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'genres' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/genresValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/genresValue' } },
                    },
                  ],
                },
              },
            },
          },
          {
            if: { properties: { claimField: { const: 'languages' } } },
            then: {
              properties: {
                previousEvidence: {
                  type: 'object',
                  properties: { value: { $ref: '#/$defs/languagesValue' } },
                },
                proposedEvidence: {
                  anyOf: [
                    { type: 'null' },
                    {
                      type: 'object',
                      properties: { value: { $ref: '#/$defs/languagesValue' } },
                    },
                  ],
                },
              },
            },
          },
        ],
      },
    },
  },
} as const;

const MS_PER_DAY = 86_400_000;

const SCHEDULER_FIELDS = new Set<string>(['status', 'deadline', 'fee', 'simultaneousSubmissions']);

const FIELD_RELEVANCE_PATTERNS: Readonly<Record<ReverifiableClaimField, readonly RegExp[]>> = {
  status: [
    /\b(open|closed|paused|accepting|reading period|currently|suspended|hiatus|submissions?\s+(are|is))\b/i,
  ],
  deadline: [
    /\b(deadline|closes?|closing|through|until|reading period|year-round|rolling|cap|january|february|march|april|may|june|july|august|september|october|november|december|20\d{2})\b/i,
  ],
  wordCount: [
    /\b(words?|word\s+count|length|pages?|lines?|poems?|maximum|minimum|up\s+to|between|limit|under|no\s+more\s+than)\b/i,
  ],
  fee: [
    /(\bfee\b|\bfrees?\b|\bno\s+fee\b|\bcharge\b|\bcost\b|\bpayment\b|\bpaid\b|\breading\s+fee\b|\btip\s+jar\b|\$|£|€|\busd\b|\bgbp\b|\beur\b|\bcad\b|\baud\b)/i,
  ],
  simultaneousSubmissions: [
    /\b(simultaneous|multiple|elsewhere|withdraw|other\s+(publications?|journals?|magazines?)|submitted\s+elsewhere)\b/i,
  ],
  previouslyPublished: [
    /\b(previously\s+published|unpublished|reprints?|original\s+work|never\s+been\s+published|not\s+been\s+published|first-time|blog|personal\s+website)\b/i,
  ],
  aiPolicy: [
    /\b(ai|artificial\s+intelligence|chatgpt|llm|machine-generated|ai-generated|generative|human-written|human\s+authors?)\b/i,
  ],
  rights: [
    /\b(rights?|serial|copyright|exclusive|non-exclusive|publication\s+rights|reprint|reverts?|archive|anthology)\b/i,
  ],
  genres: [
    /\b(fiction|poetry|poems?|nonfiction|essays?|flash|speculative|science\s+fiction|fantasy|horror|literary|translation|stor(y|ies)|genres?)\b/i,
  ],
  languages: [/\b(english|languages?|translation|translated|bilingual|spanish|french)\b/i],
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isReverifiableClaimField(value: unknown): value is ReverifiableClaimField {
  return (
    typeof value === 'string' && (REVERIFIABLE_CLAIM_FIELDS as readonly string[]).includes(value)
  );
}

function isProposalAction(value: unknown): value is ProposalAction {
  return typeof value === 'string' && (PROPOSAL_ACTIONS as readonly string[]).includes(value);
}

function isVerificationStatus(value: unknown): value is VerificationStatus {
  return typeof value === 'string' && (VERIFICATION_STATUSES as readonly string[]).includes(value);
}

function isSourceType(value: unknown): value is SourceType {
  return typeof value === 'string' && (SOURCE_TYPES as readonly string[]).includes(value);
}

function isHttpsUrl(raw: string): boolean {
  return isStrictHttpsUrl(raw);
}

function classifyFieldFreshness(
  ageDays: number | null,
  maxAgeDays: number,
  expiringWindowDays: number,
): FreshnessBucket {
  if (ageDays === null) return 'expired';
  if (ageDays < 0) return 'future_invalid';
  if (ageDays > maxAgeDays) return 'expired';
  if (maxAgeDays - ageDays <= expiringWindowDays) return 'expiring_soon';
  return 'fresh';
}

function rawOpportunityFieldValue(
  opportunity: Opportunity,
  claimField: ReverifiableClaimField,
): unknown {
  switch (claimField) {
    case 'status':
      return opportunity.status;
    case 'deadline':
      return opportunity.deadline;
    case 'wordCount':
      return opportunity.wordCount;
    case 'fee':
      return opportunity.fee;
    case 'simultaneousSubmissions':
      return opportunity.simultaneousSubmissions;
    case 'previouslyPublished':
      return opportunity.previouslyPublished;
    case 'aiPolicy':
      return opportunity.aiPolicy;
    case 'rights':
      return opportunity.rightsSummary;
    case 'genres':
      return opportunity.genres;
    case 'languages':
      return opportunity.languages;
  }
}

function findMatchingSourceEvidence(
  opportunity: Opportunity,
  claimField: ReverifiableClaimField,
): SourceEvidence | undefined {
  const targetRawField = claimField === 'rights' ? 'rightsSummary' : claimField;
  return opportunity.evidence.find(
    (source) =>
      source.claimFields.includes(claimField) || source.claimFields.includes(targetRawField),
  );
}

/**
 * Deterministic check verifying that a pasted verbatim official excerpt has
 * explicit textual relevance to the target `claimField`.
 */
export function validateExcerptRelevance(
  claimField: ReverifiableClaimField,
  excerpt: string,
): boolean {
  const trimmed = excerpt.trim();
  if (trimmed.length === 0 || trimmed.length > 500) return false;
  const patterns = FIELD_RELEVANCE_PATTERNS[claimField];
  return patterns.some((pattern) => pattern.test(trimmed));
}

/**
 * Inspect all 10 reverifiable claim fields on a single catalog entry, keeping
 * Freshness and VerificationStatus as distinct dimensions.
 */
export function inspectOpportunityFieldStates(
  entry: BatchCheckableEntry,
  asOf: string,
  maxEvidenceAgeDays: number,
  expiringSoonWindowDays = 14,
): readonly OpportunityFieldAuditState[] {
  const asOfMs = Date.parse(asOf);
  const opp = entry.opportunity;

  return REVERIFIABLE_CLAIM_FIELDS.map((claimField) => {
    const matchingElig = entry.eligibilityEvidence.filter((ev) => ev.field === claimField);
    const matchingSource = findMatchingSourceEvidence(opp, claimField);
    const primary = matchingElig[0];
    const currentValue = primary?.value ?? rawOpportunityFieldValue(opp, claimField);

    let verificationStatus: VerificationStatus | 'missing' = 'missing';
    if (matchingElig.some((ev) => ev.verificationStatus === 'disputed')) {
      verificationStatus = 'disputed';
    } else if (matchingElig.some((ev) => ev.verificationStatus === 'needs_review')) {
      verificationStatus = 'needs_review';
    } else if (matchingElig.some((ev) => ev.verificationStatus === 'stale')) {
      verificationStatus = 'stale';
    } else if (primary !== undefined) {
      verificationStatus = primary.verificationStatus;
    }

    const verifiedAt =
      primary?.verifiedAt ??
      matchingSource?.publishedOrUpdatedAt ??
      matchingSource?.retrievedAt ??
      null;
    const retrievedAt = matchingSource?.retrievedAt ?? null;
    const sourceUrl = primary?.sourceUrl ?? matchingSource?.sourceUrl ?? null;
    const excerpt = primary?.excerpt ?? matchingSource?.excerpt ?? null;
    const sourceType = primary?.sourceType ?? matchingSource?.sourceType ?? null;

    let ageDays: number | null = null;
    if (verifiedAt !== null && !Number.isNaN(asOfMs) && !Number.isNaN(Date.parse(verifiedAt))) {
      ageDays = Math.round(((asOfMs - Date.parse(verifiedAt)) / MS_PER_DAY) * 10) / 10;
    }

    const freshness = classifyFieldFreshness(ageDays, maxEvidenceAgeDays, expiringSoonWindowDays);
    const isUsable =
      verificationStatus === 'verified' &&
      sourceType !== null &&
      sourceType !== 'secondary_reference' &&
      (freshness === 'fresh' || freshness === 'expiring_soon');

    const needsReverification =
      verificationStatus !== 'verified' ||
      freshness === 'expired' ||
      freshness === 'future_invalid' ||
      sourceUrl === null ||
      excerpt === null;

    const snapshot: FieldEvidenceSnapshot = {
      value: currentValue,
      sourceUrl,
      excerpt,
      retrievedAt,
      verifiedAt,
      sourceType,
      verificationStatus,
    };

    return {
      opportunityId: opp.id,
      claimField,
      currentValue,
      verificationStatus,
      freshness,
      ageDays,
      sourceUrl,
      excerpt,
      retrievedAt,
      verifiedAt,
      sourceType,
      evidenceCount: matchingElig.length,
      effectiveDeterministicState: isUsable ? 'usable' : 'unknown_fail_closed',
      needsReverification,
      snapshot,
    };
  });
}

/**
 * Enforce WaveHunter's conservative Evidence Lifecycle transition rules.
 */
export function validateEvidenceTransition(
  input: TransitionValidationInput,
): TransitionValidationResult {
  const errors: AuditError[] = [];

  if (!input.confirmedByUser) {
    errors.push({
      path: `${input.claimField}.confirmedByUser`,
      message: 'Field reverification must be explicitly confirmed before leaving draft state.',
    });
  }

  if (input.reason.trim() === '') {
    errors.push({
      path: `${input.claimField}.reason`,
      message: 'Provide a concise reason documenting this evidence change.',
    });
  }

  if (!isIsoInstant(input.asOf)) {
    errors.push({ path: 'asOf', message: 'Expected a valid ISO 8601 asOf timestamp.' });
  }

  if (!isIsoInstant(input.verifiedAt)) {
    errors.push({
      path: `${input.claimField}.verifiedAt`,
      message: 'Reverification timestamp must be a valid ISO 8601 instant (UTC/offset).',
    });
  } else if (isIsoInstant(input.asOf) && Date.parse(input.verifiedAt) > Date.parse(input.asOf)) {
    errors.push({
      path: `${input.claimField}.verifiedAt`,
      message: 'Reverification timestamp cannot be in the future relative to asOf.',
    });
  }

  if (input.action === 'revoke') {
    if (input.proposedStatus === 'verified') {
      errors.push({
        path: `${input.claimField}.proposedStatus`,
        message: 'Revoking evidence cannot restore verified status; use stale or needs_review.',
      });
    }
    return { ok: errors.length === 0, errors };
  }

  if (input.action === 'add' && input.previousStatus !== 'missing') {
    errors.push({
      path: `${input.claimField}.action`,
      message: 'Use "replace" instead of "add" when evidence already exists for this field.',
    });
  }

  if (input.action === 'replace' && input.previousStatus === 'missing') {
    errors.push({
      path: `${input.claimField}.action`,
      message: 'Use "add" instead of "replace" when no prior evidence exists for this field.',
    });
  }

  if (input.proposedStatus === 'verified') {
    if (!isHttpsUrl(input.sourceUrl)) {
      errors.push({
        path: `${input.claimField}.sourceUrl`,
        message: 'Official evidence URL must be a valid HTTPS URL to restore verified status.',
      });
    }
    if (input.excerpt.trim() === '') {
      errors.push({
        path: `${input.claimField}.excerpt`,
        message: 'A non-empty verbatim official excerpt is required to restore verified status.',
      });
    } else if (input.excerpt.length > 500) {
      errors.push({
        path: `${input.claimField}.excerpt`,
        message: 'Verbatim excerpt must be at most 500 characters.',
      });
    } else if (!validateExcerptRelevance(input.claimField, input.excerpt)) {
      errors.push({
        path: `${input.claimField}.excerpt`,
        message: `Verbatim excerpt must explicitly relate to the "${input.claimField}" claim field.`,
      });
    }
    if (input.sourceType === 'secondary_reference') {
      errors.push({
        path: `${input.claimField}.sourceType`,
        message: 'Secondary references cannot restore verified status; use an official source.',
      });
    }
    if (input.previousStatus === 'disputed') {
      if (
        input.conflictResolutionNote === undefined ||
        input.conflictResolutionNote.trim().length < 10
      ) {
        errors.push({
          path: `${input.claimField}.conflictResolutionNote`,
          message:
            'Disputed records cannot transition to verified without an explicit official conflict-resolution note (>= 10 chars).',
        });
      }
    }
  } else {
    if (input.sourceUrl.trim() !== '' && !isHttpsUrl(input.sourceUrl)) {
      errors.push({
        path: `${input.claimField}.sourceUrl`,
        message: 'When provided, evidence URL must use HTTPS.',
      });
    }
    if (input.excerpt.length > 500) {
      errors.push({
        path: `${input.claimField}.excerpt`,
        message: 'Excerpt must be at most 500 characters.',
      });
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * Build a validated, immutable Catalog Update Proposal from user-confirmed
 * field-level reverification drafts. Never mutates the static catalog.
 */
export function buildCatalogUpdateProposal(input: {
  readonly catalogKind: OpportunityCatalog['provenance']['kind'];
  readonly entries: readonly BatchCheckableEntry[];
  readonly drafts: readonly FieldReverificationDraft[];
  readonly asOf: string;
  readonly maxEvidenceAgeDays: number;
}): ProposalValidationResult {
  const errors: AuditError[] = [];

  if (!isIsoInstant(input.asOf)) {
    return {
      ok: false,
      errors: [{ path: 'asOf', message: 'Expected a valid ISO 8601 asOf timestamp.' }],
    };
  }

  const confirmedDrafts = input.drafts.filter((draft) => draft.confirmedByUser);
  if (confirmedDrafts.length === 0) {
    return {
      ok: false,
      errors: [
        {
          path: 'changes',
          message: 'Confirm at least one field-level reverification before generating a proposal.',
        },
      ],
    };
  }

  const changes: FieldUpdateProposalItem[] = [];
  const seenKeys = new Set<string>();

  for (const draft of confirmedDrafts) {
    const key = `${draft.opportunityId}::${draft.claimField}`;
    if (seenKeys.has(key)) {
      errors.push({
        path: key,
        message: 'Duplicate field update for the same opportunity and claimField.',
      });
      continue;
    }
    seenKeys.add(key);

    const entry = input.entries.find((item) => item.opportunity.id === draft.opportunityId);
    if (entry === undefined) {
      errors.push({
        path: `${draft.opportunityId}`,
        message: `Opportunity "${draft.opportunityId}" does not exist in the active catalog.`,
      });
      continue;
    }

    const fieldStates = inspectOpportunityFieldStates(entry, input.asOf, input.maxEvidenceAgeDays);
    const currentState = fieldStates.find((item) => item.claimField === draft.claimField);
    if (currentState === undefined) {
      errors.push({
        path: `${draft.opportunityId}.${draft.claimField}`,
        message: `Unsupported claim field "${draft.claimField}".`,
      });
      continue;
    }

    const transition = validateEvidenceTransition({
      previousStatus: currentState.verificationStatus,
      proposedStatus: draft.targetStatus,
      action: draft.action,
      claimField: draft.claimField,
      sourceUrl: draft.sourceUrl,
      excerpt: draft.excerpt,
      sourceType: draft.sourceType,
      verifiedAt: draft.verifiedAt,
      asOf: input.asOf,
      reason: draft.reason,
      conflictResolutionNote: draft.conflictResolutionNote,
      confirmedByUser: draft.confirmedByUser,
    });
    if (!transition.ok) {
      errors.push(...transition.errors);
      continue;
    }

    let resolvedValue: unknown =
      draft.proposedValue !== undefined ? draft.proposedValue : currentState.currentValue;

    if (draft.action !== 'revoke') {
      if (draft.claimField === 'rights' && draft.targetStatus === 'verified') {
        const normalized = normalizeRealRightsValue(entry.opportunity, draft.excerpt);
        if (normalized === undefined) {
          errors.push({
            path: `${draft.claimField}.excerpt`,
            message:
              'Rights excerpt must explicitly state concrete publication/serial rights to restore verified structured rights.',
          });
          continue;
        }
        resolvedValue = draft.proposedValue !== undefined ? draft.proposedValue : normalized;
      }

      const valueCheck = validateOpportunityFieldValue(draft.claimField, resolvedValue, {
        requireStructuredRights: true,
      });
      if (!valueCheck.ok) {
        errors.push(
          ...valueCheck.errors.map((err) => ({
            path: `${draft.opportunityId}.${err.path}`,
            message: err.message,
          })),
        );
        continue;
      }
      resolvedValue = valueCheck.value;
    }

    const proposedEvidence: FieldEvidenceSnapshot | null =
      draft.action === 'revoke'
        ? null
        : {
            value: resolvedValue,
            sourceUrl: draft.sourceUrl.trim(),
            excerpt: draft.excerpt.trim(),
            retrievedAt: draft.verifiedAt,
            verifiedAt: draft.verifiedAt,
            sourceType: draft.sourceType,
            verificationStatus: draft.targetStatus,
          };

    changes.push({
      opportunityId: draft.opportunityId,
      claimField: draft.claimField,
      action: draft.action,
      previousEvidence: currentState.snapshot,
      proposedEvidence,
      previousStatus: currentState.verificationStatus,
      proposedStatus: draft.targetStatus,
      verifiedAt: draft.verifiedAt,
      reason: draft.reason.trim(),
      ...(draft.conflictResolutionNote !== undefined && draft.conflictResolutionNote.trim() !== ''
        ? { conflictResolutionNote: draft.conflictResolutionNote.trim() }
        : {}),
      confirmedByUser: true,
    });
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  const stamp = input.asOf.replace(/[:.]/g, '-');
  const proposal: CatalogUpdateProposal = {
    schema: 'wavehunter-catalog-update-proposal/v1',
    proposalId: `proposal-${input.catalogKind}-${stamp}-${changes.length}f`,
    catalogKind: input.catalogKind,
    createdAt: input.asOf,
    asOf: input.asOf,
    appliedToStaticCatalog: false,
    manuscriptTextIncluded: false,
    changes,
  };

  assertNoManuscriptInExport(proposal);
  return { ok: true, value: proposal };
}

function equalSnapshot(left: FieldEvidenceSnapshot, right: FieldEvidenceSnapshot): boolean {
  return (
    JSON.stringify(left.value) === JSON.stringify(right.value) &&
    left.sourceUrl === right.sourceUrl &&
    left.excerpt === right.excerpt &&
    left.retrievedAt === right.retrievedAt &&
    left.verifiedAt === right.verifiedAt &&
    left.sourceType === right.sourceType &&
    left.verificationStatus === right.verificationStatus
  );
}

/**
 * Strictly validate an imported or externally provided Catalog Update Proposal
 * against the active static catalog entries so forged, tampered, unconfirmed,
 * or non-compliant proposals are always rejected.
 */
export function validateCatalogUpdateProposal(
  raw: unknown,
  entries: readonly BatchCheckableEntry[],
  asOf: string,
  maxEvidenceAgeDays = 90,
): ProposalValidationResult {
  const errors: AuditError[] = [];

  if (!isRecord(raw)) {
    return { ok: false, errors: [{ path: 'root', message: 'Expected a JSON object proposal.' }] };
  }

  try {
    assertNoManuscriptInExport(raw);
  } catch (err) {
    return {
      ok: false,
      errors: [
        {
          path: 'privacy',
          message: err instanceof Error ? err.message : 'Forbidden manuscript key detected.',
        },
      ],
    };
  }

  const ALLOWED_ROOT_KEYS = new Set([
    'schema',
    'proposalId',
    'catalogKind',
    'createdAt',
    'asOf',
    'appliedToStaticCatalog',
    'manuscriptTextIncluded',
    'changes',
  ]);
  for (const key of Object.keys(raw)) {
    if (!ALLOWED_ROOT_KEYS.has(key)) {
      errors.push({ path: key, message: `Unexpected root property "${key}" is not allowed.` });
    }
  }

  if (raw['schema'] !== 'wavehunter-catalog-update-proposal/v1') {
    errors.push({
      path: 'schema',
      message: 'Expected schema "wavehunter-catalog-update-proposal/v1".',
    });
  }
  if (typeof raw['proposalId'] !== 'string' || raw['proposalId'].trim() === '') {
    errors.push({ path: 'proposalId', message: 'Expected a non-empty proposalId.' });
  }
  const catalogKind = raw['catalogKind'];
  if (catalogKind !== 'verified_live' && catalogKind !== 'synthetic_demo') {
    errors.push({
      path: 'catalogKind',
      message: 'Expected catalogKind "verified_live" or "synthetic_demo".',
    });
  }
  if (typeof raw['createdAt'] !== 'string' || !isIsoInstant(raw['createdAt'])) {
    errors.push({ path: 'createdAt', message: 'Expected a valid ISO 8601 createdAt instant.' });
  }
  if (typeof raw['asOf'] !== 'string' || !isIsoInstant(raw['asOf'])) {
    errors.push({ path: 'asOf', message: 'Expected a valid ISO 8601 asOf instant.' });
  }
  if (raw['appliedToStaticCatalog'] !== false) {
    errors.push({
      path: 'appliedToStaticCatalog',
      message: 'Update proposals must set appliedToStaticCatalog: false (never auto-applied).',
    });
  }
  if (raw['manuscriptTextIncluded'] !== false) {
    errors.push({
      path: 'manuscriptTextIncluded',
      message: 'Update proposals must attest manuscriptTextIncluded: false.',
    });
  }

  const rawChanges = raw['changes'];
  if (!Array.isArray(rawChanges) || rawChanges.length === 0) {
    errors.push({ path: 'changes', message: 'Proposal must include at least one field change.' });
    return { ok: false, errors };
  }

  const validatedChanges: FieldUpdateProposalItem[] = [];
  const seenKeys = new Set<string>();

  const ALLOWED_CHANGE_KEYS = new Set([
    'opportunityId',
    'claimField',
    'action',
    'previousEvidence',
    'proposedEvidence',
    'previousStatus',
    'proposedStatus',
    'verifiedAt',
    'reason',
    'conflictResolutionNote',
    'confirmedByUser',
  ]);
  const ALLOWED_SNAPSHOT_KEYS = new Set([
    'value',
    'sourceUrl',
    'excerpt',
    'retrievedAt',
    'verifiedAt',
    'sourceType',
    'verificationStatus',
  ]);

  rawChanges.forEach((item, index) => {
    const path = `changes[${index}]`;
    if (!isRecord(item)) {
      errors.push({ path, message: 'Expected a change object.' });
      return;
    }
    for (const key of Object.keys(item)) {
      if (!ALLOWED_CHANGE_KEYS.has(key)) {
        errors.push({
          path: `${path}.${key}`,
          message: `Unexpected change property "${key}" is not allowed.`,
        });
        return;
      }
    }

    const opportunityId = item['opportunityId'];
    const claimField = item['claimField'];
    const action = item['action'];
    const previousStatus = item['previousStatus'];
    const proposedStatus = item['proposedStatus'];
    const verifiedAt = item['verifiedAt'];
    const reason = item['reason'];
    const confirmedByUser = item['confirmedByUser'];
    const conflictResolutionNote =
      typeof item['conflictResolutionNote'] === 'string'
        ? item['conflictResolutionNote']
        : undefined;

    if (typeof opportunityId !== 'string' || opportunityId.trim() === '') {
      errors.push({ path: `${path}.opportunityId`, message: 'Expected non-empty opportunityId.' });
      return;
    }
    if (!isReverifiableClaimField(claimField)) {
      errors.push({ path: `${path}.claimField`, message: 'Unsupported claimField.' });
      return;
    }
    if (!isProposalAction(action)) {
      errors.push({ path: `${path}.action`, message: 'Expected add, replace, or revoke.' });
      return;
    }
    if (!isVerificationStatus(proposedStatus)) {
      errors.push({
        path: `${path}.proposedStatus`,
        message: 'Expected verified, needs_review, stale, or disputed.',
      });
      return;
    }
    if (typeof verifiedAt !== 'string' || !isIsoInstant(verifiedAt)) {
      errors.push({ path: `${path}.verifiedAt`, message: 'Expected a valid ISO 8601 instant.' });
      return;
    }
    if (typeof reason !== 'string' || reason.trim() === '') {
      errors.push({ path: `${path}.reason`, message: 'Expected a non-empty reason.' });
      return;
    }
    if (confirmedByUser !== true) {
      errors.push({
        path: `${path}.confirmedByUser`,
        message: 'Unconfirmed draft fields cannot appear in a validated update proposal.',
      });
      return;
    }

    const dedupeKey = `${opportunityId}::${claimField}`;
    if (seenKeys.has(dedupeKey)) {
      errors.push({ path, message: `Duplicate change for ${dedupeKey}.` });
      return;
    }
    seenKeys.add(dedupeKey);

    const entry = entries.find((candidate) => candidate.opportunity.id === opportunityId);
    if (entry === undefined) {
      errors.push({
        path: `${path}.opportunityId`,
        message: `Opportunity "${opportunityId}" was not found in the active catalog.`,
      });
      return;
    }

    const actualState = inspectOpportunityFieldStates(entry, asOf, maxEvidenceAgeDays).find(
      (state) => state.claimField === claimField,
    );
    if (actualState === undefined) {
      errors.push({ path: `${path}.claimField`, message: 'Could not inspect claimField.' });
      return;
    }

    if (previousStatus !== actualState.verificationStatus) {
      errors.push({
        path: `${path}.previousStatus`,
        message: `previousStatus "${String(previousStatus)}" does not match static catalog status "${actualState.verificationStatus}".`,
      });
      return;
    }

    const prevEv = item['previousEvidence'];
    if (!isRecord(prevEv)) {
      errors.push({
        path: `${path}.previousEvidence`,
        message: 'Expected a previousEvidence snapshot object.',
      });
      return;
    }
    for (const key of Object.keys(prevEv)) {
      if (!ALLOWED_SNAPSHOT_KEYS.has(key)) {
        errors.push({
          path: `${path}.previousEvidence.${key}`,
          message: `Unexpected previousEvidence property "${key}" is not allowed.`,
        });
        return;
      }
    }
    const prevValueCheck = validateOpportunityFieldValue(claimField, prevEv['value'], {
      requireStructuredRights: false,
    });
    if (!prevValueCheck.ok) {
      errors.push(
        ...prevValueCheck.errors.map((err) => ({
          path: `${path}.previousEvidence.value.${err.path}`,
          message: err.message,
        })),
      );
      return;
    }
    if (!equalSnapshot(prevEv as unknown as FieldEvidenceSnapshot, actualState.snapshot)) {
      errors.push({
        path: `${path}.previousEvidence`,
        message:
          'previousEvidence does not match the current static catalog snapshot (possible stale or forged proposal).',
      });
      return;
    }

    const propEv = item['proposedEvidence'];
    let normalizedProposedEvidence: FieldEvidenceSnapshot | null = null;
    if (action === 'revoke') {
      if (propEv !== null) {
        errors.push({
          path: `${path}.proposedEvidence`,
          message: 'Revoke actions must set proposedEvidence to null.',
        });
        return;
      }
    } else {
      if (!isRecord(propEv)) {
        errors.push({
          path: `${path}.proposedEvidence`,
          message: 'Add/replace actions must include a proposedEvidence object.',
        });
        return;
      }
      for (const key of Object.keys(propEv)) {
        if (!ALLOWED_SNAPSHOT_KEYS.has(key)) {
          errors.push({
            path: `${path}.proposedEvidence.${key}`,
            message: `Unexpected proposedEvidence property "${key}" is not allowed.`,
          });
          return;
        }
      }
      const pUrl = propEv['sourceUrl'];
      const pExcerpt = propEv['excerpt'];
      const pSourceType = propEv['sourceType'];
      const pVerifiedAt = propEv['verifiedAt'];
      const pRetrievedAt = propEv['retrievedAt'];
      const pStatus = propEv['verificationStatus'];
      if (
        typeof pUrl !== 'string' ||
        !isStrictHttpsUrl(pUrl) ||
        typeof pExcerpt !== 'string' ||
        pExcerpt.trim().length === 0 ||
        pExcerpt.length > 500 ||
        !isSourceType(pSourceType) ||
        typeof pVerifiedAt !== 'string' ||
        !isIsoInstant(pVerifiedAt) ||
        pVerifiedAt !== verifiedAt ||
        typeof pRetrievedAt !== 'string' ||
        !isIsoInstant(pRetrievedAt) ||
        pStatus !== proposedStatus
      ) {
        errors.push({
          path: `${path}.proposedEvidence`,
          message: 'Malformed proposedEvidence fields, invalid URL/timestamp, or status mismatch.',
        });
        return;
      }

      const propValueCheck = validateOpportunityFieldValue(claimField, propEv['value'], {
        requireStructuredRights: true,
      });
      if (!propValueCheck.ok) {
        errors.push(
          ...propValueCheck.errors.map((err) => ({
            path: `${path}.proposedEvidence.value.${err.path}`,
            message: err.message,
          })),
        );
        return;
      }

      const transition = validateEvidenceTransition({
        previousStatus: actualState.verificationStatus,
        proposedStatus,
        action,
        claimField,
        sourceUrl: pUrl,
        excerpt: pExcerpt,
        sourceType: pSourceType,
        verifiedAt,
        asOf,
        reason,
        conflictResolutionNote,
        confirmedByUser: true,
      });
      if (!transition.ok) {
        errors.push(
          ...transition.errors.map((err) => ({
            path: `${path}.${err.path}`,
            message: err.message,
          })),
        );
        return;
      }

      normalizedProposedEvidence = {
        value: propValueCheck.value,
        sourceUrl: pUrl,
        excerpt: pExcerpt,
        retrievedAt: pRetrievedAt,
        verifiedAt: pVerifiedAt,
        sourceType: pSourceType,
        verificationStatus: proposedStatus,
      };
    }

    if (action === 'revoke') {
      const transition = validateEvidenceTransition({
        previousStatus: actualState.verificationStatus,
        proposedStatus,
        action,
        claimField,
        sourceUrl: '',
        excerpt: '',
        sourceType: 'official_guidelines',
        verifiedAt,
        asOf,
        reason,
        conflictResolutionNote,
        confirmedByUser: true,
      });
      if (!transition.ok) {
        errors.push(
          ...transition.errors.map((err) => ({
            path: `${path}.${err.path}`,
            message: err.message,
          })),
        );
        return;
      }
    }

    validatedChanges.push({
      opportunityId,
      claimField,
      action,
      previousEvidence: actualState.snapshot,
      proposedEvidence: normalizedProposedEvidence,
      previousStatus: actualState.verificationStatus,
      proposedStatus,
      verifiedAt,
      reason: reason.trim(),
      ...(conflictResolutionNote !== undefined && conflictResolutionNote.trim() !== ''
        ? { conflictResolutionNote: conflictResolutionNote.trim() }
        : {}),
      confirmedByUser: true,
    });
  });

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      schema: 'wavehunter-catalog-update-proposal/v1',
      proposalId: raw['proposalId'] as string,
      catalogKind: catalogKind as OpportunityCatalog['provenance']['kind'],
      createdAt: raw['createdAt'] as string,
      asOf: raw['asOf'] as string,
      appliedToStaticCatalog: false,
      manuscriptTextIncluded: false,
      changes: validatedChanges,
    },
  };
}

export function serializeUpdateProposalJson(proposal: CatalogUpdateProposal): string {
  assertNoManuscriptInExport(proposal);
  return JSON.stringify(proposal, null, 2);
}

export function parseAndValidateUpdateProposalJson(
  rawJson: string,
  entries: readonly BatchCheckableEntry[],
  asOf: string,
  maxEvidenceAgeDays = 90,
): ProposalValidationResult {
  if (rawJson.trim() === '') {
    return {
      ok: false,
      errors: [{ path: 'json', message: 'Paste a Catalog Update Proposal JSON document.' }],
    };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return { ok: false, errors: [{ path: 'json', message: 'Invalid JSON syntax.' }] };
  }
  return validateCatalogUpdateProposal(parsed, entries, asOf, maxEvidenceAgeDays);
}

function updateOpportunityFieldCopy(
  opportunity: Opportunity,
  claimField: ReverifiableClaimField,
  value: unknown,
): Opportunity {
  switch (claimField) {
    case 'status':
      return { ...opportunity, status: value as Opportunity['status'] };
    case 'deadline':
      return { ...opportunity, deadline: value as Opportunity['deadline'] };
    case 'wordCount':
      return { ...opportunity, wordCount: value as Opportunity['wordCount'] };
    case 'fee':
      return { ...opportunity, fee: value as Opportunity['fee'] };
    case 'simultaneousSubmissions':
      return {
        ...opportunity,
        simultaneousSubmissions: value as Opportunity['simultaneousSubmissions'],
      };
    case 'previouslyPublished':
      return {
        ...opportunity,
        previouslyPublished: value as Opportunity['previouslyPublished'],
      };
    case 'aiPolicy':
      return { ...opportunity, aiPolicy: value as Opportunity['aiPolicy'] };
    case 'genres':
      return { ...opportunity, genres: value as Opportunity['genres'] };
    case 'languages':
      return { ...opportunity, languages: value as Opportunity['languages'] };
    case 'rights': {
      if (isRecord(value) && typeof value['summary'] === 'string') {
        return { ...opportunity, rightsSummary: value['summary'] };
      }
      if (typeof value === 'string') {
        return { ...opportunity, rightsSummary: value };
      }
      return opportunity;
    }
  }
}

/**
 * Pure, non-mutating in-memory preview: applies ONLY the explicitly validated
 * field-level changes in `proposal` to cloned copies of the matching entries so
 * `evaluateEligibility()` and `planSubmissions()` can simulate the exact impact
 * without mutating the static catalog or affecting any other field/record.
 */
export function applyValidatedProposalToEntries(
  entries: readonly BatchCheckableEntry[],
  proposal: CatalogUpdateProposal,
): readonly BatchCheckableEntry[] {
  const changesByOpp = new Map<string, FieldUpdateProposalItem[]>();
  for (const change of proposal.changes) {
    const list = changesByOpp.get(change.opportunityId) ?? [];
    list.push(change);
    changesByOpp.set(change.opportunityId, list);
  }

  return entries.map((entry) => {
    const oppChanges = changesByOpp.get(entry.opportunity.id);
    if (oppChanges === undefined || oppChanges.length === 0) {
      // Untouched record: preserve verbatim reference/immutability.
      return entry;
    }

    let nextOpportunity: Opportunity = {
      ...entry.opportunity,
      evidence: [...entry.opportunity.evidence],
    };
    let nextEligibilityEvidence: EligibilityEvidence[] = [...entry.eligibilityEvidence];
    let nextSchedulerEvidence: SchedulerEvidence[] = [...(entry.schedulerEvidence ?? [])];

    for (const change of oppChanges) {
      // Remove only prior evidence for this exact claimField.
      nextEligibilityEvidence = nextEligibilityEvidence.filter(
        (ev) => ev.field !== change.claimField,
      );
      if (SCHEDULER_FIELDS.has(change.claimField)) {
        nextSchedulerEvidence = nextSchedulerEvidence.filter(
          (ev) => ev.field !== change.claimField,
        );
      }

      if (change.action === 'revoke' || change.proposedEvidence === null) {
        // Keep conservative revoked state: no verified evidence for this field.
        if (
          change.previousEvidence.sourceUrl !== null &&
          change.previousEvidence.excerpt !== null &&
          change.previousEvidence.sourceType !== null
        ) {
          nextEligibilityEvidence.push({
            field: change.claimField,
            value: change.previousEvidence.value,
            sourceUrl: change.previousEvidence.sourceUrl,
            excerpt: change.previousEvidence.excerpt,
            verifiedAt: change.verifiedAt,
            sourceType: change.previousEvidence.sourceType,
            verificationStatus: change.proposedStatus,
          });
          if (SCHEDULER_FIELDS.has(change.claimField)) {
            nextSchedulerEvidence.push({
              opportunityId: entry.opportunity.id,
              field: change.claimField as ScheduleEvidenceField,
              value: change.previousEvidence.value,
              sourceUrl: change.previousEvidence.sourceUrl,
              excerpt: change.previousEvidence.excerpt,
              verifiedAt: change.verifiedAt,
              sourceType: change.previousEvidence.sourceType,
              status: change.proposedStatus,
            });
          }
        }
        continue;
      }

      const prop = change.proposedEvidence;
      if (prop.sourceUrl === null || prop.excerpt === null || prop.sourceType === null) {
        continue;
      }

      nextOpportunity = updateOpportunityFieldCopy(nextOpportunity, change.claimField, prop.value);

      const newElig: EligibilityEvidence = {
        field: change.claimField,
        value: prop.value,
        sourceUrl: prop.sourceUrl,
        excerpt: prop.excerpt,
        verifiedAt: change.verifiedAt,
        sourceType: prop.sourceType,
        verificationStatus: change.proposedStatus,
      };
      nextEligibilityEvidence.push(newElig);

      if (SCHEDULER_FIELDS.has(change.claimField)) {
        nextSchedulerEvidence.push({
          opportunityId: entry.opportunity.id,
          field: change.claimField as ScheduleEvidenceField,
          value: prop.value,
          sourceUrl: prop.sourceUrl,
          excerpt: prop.excerpt,
          verifiedAt: change.verifiedAt,
          sourceType: prop.sourceType,
          status: change.proposedStatus,
        });
      }
    }

    return {
      sourceKind: entry.sourceKind,
      opportunity: nextOpportunity,
      eligibilityEvidence: nextEligibilityEvidence,
      schedulerEvidence: nextSchedulerEvidence,
    };
  });
}

/**
 * Determine the UI-facing reverification stage for a record while strictly
 * separating Draft edits from validated, confirmed Reverification Proposals.
 */
export function classifyRecordReverificationStage(
  record: OpportunityAuditRecord,
  draftsForRecord: readonly FieldReverificationDraft[],
  validatedProposal: CatalogUpdateProposal | null,
): ReverificationUiStage {
  const proposalChanges =
    validatedProposal?.changes.filter((change) => change.opportunityId === record.opportunityId) ??
    [];

  if (
    proposalChanges.length > 0 &&
    proposalChanges.every((change) => change.proposedStatus === 'verified') &&
    draftsForRecord.every((draft) => draft.confirmedByUser)
  ) {
    return 'reverified';
  }

  if (draftsForRecord.length > 0) {
    return 'reverification_draft';
  }

  const needsAction =
    record.verificationStatus !== 'verified' ||
    record.freshness === 'expired' ||
    record.freshness === 'future_invalid';

  return needsAction ? 'needs_reverification' : 'up_to_date';
}

export function freshnessLabel(bucket: FreshnessBucket): string {
  switch (bucket) {
    case 'fresh':
      return 'Fresh';
    case 'expiring_soon':
      return 'Expiring Soon';
    case 'expired':
      return 'Expired';
    case 'future_invalid':
      return 'Future Invalid';
  }
}

export function freshnessBadgeClass(bucket: FreshnessBucket): string {
  if (bucket === 'fresh') return 'badge badge--open';
  if (bucket === 'expiring_soon') return 'badge badge--unknown';
  return 'badge badge--closed';
}

export function stageBadgeInfo(stage: ReverificationUiStage): {
  readonly label: string;
  readonly className: string;
} {
  switch (stage) {
    case 'up_to_date':
      return { label: 'Fresh & Verified', className: 'badge badge--open' };
    case 'needs_reverification':
      return { label: 'Needs Reverification', className: 'badge badge--closed' };
    case 'reverification_draft':
      return { label: 'Reverification Draft', className: 'badge badge--unknown' };
    case 'reverified':
      return { label: 'Reverified (Proposal Only)', className: 'badge badge--diff' };
  }
}
