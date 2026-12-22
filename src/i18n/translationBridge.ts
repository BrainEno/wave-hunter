/**
 * Agent-Powered Literary Translation Bridge (`wavehunter-opportunity-translation/v1`).
 *
 * Lets any user-controlled Agent (BYOK OpenAI-compatible endpoint OR external
 * user agent via copy/paste JSON contract) translate WaveHunter opportunities
 * or pasted external English submission pages into high-accuracy Simplified
 * Chinese using WaveHunter's canonical literary publishing glossary.
 *
 * Security & Integrity Guarantees:
 * - Never mutates canonical English facts (`wordCount`, `fee`, `deadline`, etc.).
 * - Never sends or accepts manuscript text (`assertNoManuscriptInExport`).
 * - Strict Draft 2020-12 JSON Schema + runtime fail-closed validation.
 * - Deterministic source fingerprinting detects stale translations automatically.
 * - BYOK router calls enforce HTTPS or loopback (`localhost` / `127.0.0.1`).
 */

import type { Opportunity } from '../domain/opportunity';
import { isIsoInstant, isRecord, isStrictHttpsUrl, parseHttpUrl } from '../domain/validation';
import { assertNoManuscriptInExport } from '../export/dossierExporter';
import { formatGlossaryForAgentPrompt } from './glossary';
import type { OpportunityTranslationEntry, OpportunityTranslationPackage } from './types';

export const OPPORTUNITY_TRANSLATION_SCHEMA_VERSION = 'wavehunter-opportunity-translation/v1';

export const USER_TRANSLATIONS_STORAGE_KEY = 'wavehunter.userAgentTranslations.v1';
export const USER_TRANSLATIONS_STORAGE_VERSION = 1;

export const OPPORTUNITY_TRANSLATION_JSON_SCHEMA = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  title: 'WaveHunter Opportunity Translation Package',
  type: 'object',
  additionalProperties: false,
  required: [
    'schema',
    'opportunityId',
    'locale',
    'sourceUrl',
    'sourceFingerprint',
    'translatorAgent',
    'translatedAt',
    'manuscriptTextIncluded',
    'translation',
  ],
  properties: {
    schema: { const: OPPORTUNITY_TRANSLATION_SCHEMA_VERSION },
    opportunityId: { type: 'string', minLength: 1 },
    locale: { const: 'zh-CN' },
    sourceUrl: {
      type: 'string',
      pattern:
        '^https://([A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?(?:\\.[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?)+)(?::\\d{1,5})?(?:/[^\\s]*)?$',
    },
    sourceFingerprint: { type: 'string', pattern: '^fp-[0-9a-f]{8}$' },
    translatorAgent: { type: 'string', minLength: 1, maxLength: 120 },
    translatedAt: {
      type: 'string',
      pattern:
        '^\\d{4}-((0[13578]|1[02])-(0[1-9]|[12]\\d|3[01])|(0[469]|11)-(0[1-9]|[12]\\d|30)|02-(0[1-9]|1\\d|2[0-9]))T([01]\\d|2[0-3]):[0-5]\\d:[0-5]\\d(\\.\\d{1,3})?(Z|[+-]([01]\\d|2[0-3]):[0-5]\\d)$',
    },
    manuscriptTextIncluded: { const: false },
    translation: {
      type: 'object',
      additionalProperties: false,
      required: ['title', 'submissionRequirementsSummary', 'rightsSummary', 'evidenceExcerpts'],
      properties: {
        title: { type: 'string', minLength: 1, maxLength: 240 },
        submissionRequirementsSummary: { type: 'string', minLength: 1, maxLength: 2000 },
        rightsSummary: { type: 'string', minLength: 1, maxLength: 1000 },
        aiPolicySummary: { type: 'string', minLength: 1, maxLength: 1000 },
        evidenceExcerpts: {
          type: 'object',
          additionalProperties: { type: 'string', minLength: 1, maxLength: 1000 },
        },
      },
    },
  },
} as const;

/**
 * Compute a deterministic 32-bit FNV-1a fingerprint over arbitrary text
 * (used to bind external BYOK pre-send confirmations to the exact pasted text).
 */
export function computeTextFingerprint(text: string): string {
  const normalized = text.trim();
  let hash = 0x811c9dc5;
  for (let i = 0; i < normalized.length; i += 1) {
    hash ^= normalized.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `txt-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Compute a deterministic 32-bit FNV-1a fingerprint over an opportunity's
 * canonical English text fields so stale translations are detected cleanly.
 */
export function computeOpportunitySourceFingerprint(opportunity: Opportunity): string {
  const canonical = JSON.stringify({
    title: opportunity.title,
    submissionRequirementsSummary: opportunity.submissionRequirementsSummary,
    rightsSummary: opportunity.rightsSummary,
    aiPolicySummary: opportunity.aiPolicy.summary ?? null,
    evidence: opportunity.evidence.map((e) => ({
      sourceId: e.sourceId,
      excerpt: e.excerpt ?? null,
    })),
  });
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i += 1) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `fp-${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * Build a glossary-grounded, fail-closed Agent Translation Prompt for a
 * WaveHunter opportunity so ANY external user agent can return a validated
 * `wavehunter-opportunity-translation/v1` JSON package.
 */
export function buildAgentTranslationPrompt(opportunity: Opportunity): string {
  const fingerprint = computeOpportunitySourceFingerprint(opportunity);
  const excerptsPayload: Record<string, string> = {};
  for (const ev of opportunity.evidence) {
    if (ev.excerpt !== undefined && ev.excerpt.trim() !== '') {
      excerptsPayload[ev.sourceId] = ev.excerpt;
    }
  }

  return [
    'You are translating an English literary submission opportunity into accurate, publication-grade Simplified Chinese (简体中文) for a non-English writer.',
    '',
    'STRICT ACCURACY RULES:',
    '1. Follow the Literary Publishing Glossary below verbatim for all rights, fee, simultaneous-submission, and AI-policy terms.',
    '2. NEVER invent, round, or alter numbers, word limits, fees, deadlines, currencies, or URLs.',
    '3. Preserve conservative uncertainty ("unknown", "stale", "disputed") faithfully.',
    '4. Output ONLY a single valid JSON object matching `wavehunter-opportunity-translation/v1` with `manuscriptTextIncluded: false` and no extra keys.',
    '',
    'LITERARY PUBLISHING GLOSSARY (EN => 简体中文):',
    formatGlossaryForAgentPrompt(),
    '',
    'SOURCE OPPORTUNITY (JSON):',
    JSON.stringify(
      {
        opportunityId: opportunity.id,
        sourceUrl: opportunity.officialSubmissionUrl,
        sourceFingerprint: fingerprint,
        title: opportunity.title,
        submissionRequirementsSummary: opportunity.submissionRequirementsSummary,
        rightsSummary: opportunity.rightsSummary,
        ...(opportunity.aiPolicy.summary !== undefined
          ? { aiPolicySummary: opportunity.aiPolicy.summary }
          : {}),
        evidenceExcerpts: excerptsPayload,
      },
      null,
      2,
    ),
    '',
    'REQUIRED OUTPUT JSON SHAPE:',
    JSON.stringify(
      {
        schema: OPPORTUNITY_TRANSLATION_SCHEMA_VERSION,
        opportunityId: opportunity.id,
        locale: 'zh-CN',
        sourceUrl: opportunity.officialSubmissionUrl,
        sourceFingerprint: fingerprint,
        translatorAgent: '<your-agent-or-model-name>',
        translatedAt: '<current-ISO-8601-UTC-timestamp>',
        manuscriptTextIncluded: false,
        translation: {
          title: '<中文标题>',
          submissionRequirementsSummary: '<中文投稿要求摘要>',
          rightsSummary: '<中文版权条款摘要>',
          ...(opportunity.aiPolicy.summary !== undefined
            ? { aiPolicySummary: '<中文 AI 政策说明>' }
            : {}),
          evidenceExcerpts: Object.fromEntries(
            Object.keys(excerptsPayload).map((id) => [id, '<对应证据中文译文>']),
          ),
        },
      },
      null,
      2,
    ),
  ].join('\n');
}

/**
 * Build a glossary-grounded Agent prompt for translating a pasted external
 * English publisher submission guidelines page into structured Simplified Chinese.
 */
export function buildExternalPageTranslationPrompt(
  rawEnglishText: string,
  sourceUrl?: string,
): string {
  const safeUrl = sourceUrl?.trim() || 'Not provided';
  return [
    'You are a literary submission translator assisting a non-English writer applying to an English-language literary magazine or press.',
    '',
    'TASK:',
    'Translate and distill the pasted official English submission guidelines into accurate Simplified Chinese (简体中文).',
    '1. Strictly follow the Literary Publishing Glossary below.',
    '2. Preserve all exact word limits, fees, currencies, deadlines, timezones, and rights terms verbatim in parentheses when helpful.',
    '3. If a rule (fee, deadline, simultaneous submissions, reprints, AI policy, rights) is NOT stated in the text, explicitly mark it as「官方未明示（切勿臆测）」.',
    '4. Output clean Chinese bullet points covering: 开放状态与截止日期、征稿体裁与字数、审稿费与稿费、一稿多投与已发表作品规则、版权归属、AI 政策、投稿格式与渠道、中文核心摘要。',
    '',
    'LITERARY PUBLISHING GLOSSARY (EN => 简体中文):',
    formatGlossaryForAgentPrompt(),
    '',
    `OFFICIAL SOURCE URL: ${safeUrl}`,
    'OFFICIAL ENGLISH GUIDELINES TEXT:',
    rawEnglishText.trim(),
  ].join('\n');
}

export type TranslationValidationResult =
  | { readonly ok: true; readonly value: OpportunityTranslationPackage }
  | { readonly ok: false; readonly errors: readonly string[] };

const ALLOWED_ROOT_KEYS = new Set([
  'schema',
  'opportunityId',
  'locale',
  'sourceUrl',
  'sourceFingerprint',
  'translatorAgent',
  'translatedAt',
  'manuscriptTextIncluded',
  'translation',
]);

const ALLOWED_TRANSLATION_KEYS = new Set([
  'title',
  'submissionRequirementsSummary',
  'rightsSummary',
  'aiPolicySummary',
  'evidenceExcerpts',
]);

/**
 * Strictly validate an imported or Agent-returned translation package.
 * Rejects malformed JSON, wrong schema, unexpected keys, invalid URLs/timestamps,
 * any forbidden manuscript key, and — when bound to a target `Opportunity` —
 * verifies exact `opportunityId`, canonical `officialSubmissionUrl`, live
 * `sourceFingerprint` (rejecting stale packages), and valid `evidence.sourceId` keys.
 *
 * Conservative strategy for `evidenceExcerpts`:
 * - Any extra or unknown `sourceId` not present on `targetOpportunity.evidence` is REJECTED.
 * - Omitted `sourceId` keys are permitted and safely fall back to curated ZH / original EN
 *   during rendering so partial evidence translations never fabricate or corrupt quotes.
 */
export function validateOpportunityTranslationPackage(
  raw: unknown,
  targetOpportunity?: Opportunity,
): TranslationValidationResult {
  const errors: string[] = [];

  if (!isRecord(raw)) {
    return { ok: false, errors: ['Expected a JSON object translation package.'] };
  }

  try {
    assertNoManuscriptInExport(raw);
  } catch (err) {
    return {
      ok: false,
      errors: [err instanceof Error ? err.message : 'Forbidden manuscript key detected.'],
    };
  }

  for (const key of Object.keys(raw)) {
    if (!ALLOWED_ROOT_KEYS.has(key)) {
      errors.push(`Unexpected root key "${key}" is not allowed.`);
    }
  }

  if (raw['schema'] !== OPPORTUNITY_TRANSLATION_SCHEMA_VERSION) {
    errors.push(`Expected schema "${OPPORTUNITY_TRANSLATION_SCHEMA_VERSION}".`);
  }

  const opportunityId = raw['opportunityId'];
  if (typeof opportunityId !== 'string' || opportunityId.trim() === '') {
    errors.push('Expected a non-empty opportunityId.');
  } else if (targetOpportunity !== undefined && opportunityId !== targetOpportunity.id) {
    errors.push(
      `opportunityId "${opportunityId}" does not match selected opportunity "${targetOpportunity.id}".`,
    );
  }

  if (raw['locale'] !== 'zh-CN') {
    errors.push('Expected locale "zh-CN".');
  }

  const sourceUrl = raw['sourceUrl'];
  if (typeof sourceUrl !== 'string' || !isStrictHttpsUrl(sourceUrl)) {
    errors.push('Expected sourceUrl to be a valid HTTPS URL with a valid domain hostname.');
  } else if (
    targetOpportunity !== undefined &&
    sourceUrl !== targetOpportunity.officialSubmissionUrl
  ) {
    errors.push(
      `sourceUrl "${sourceUrl}" does not match the canonical officialSubmissionUrl "${targetOpportunity.officialSubmissionUrl}" for "${targetOpportunity.id}".`,
    );
  }

  const sourceFingerprint = raw['sourceFingerprint'];
  if (typeof sourceFingerprint !== 'string' || !/^fp-[0-9a-f]{8}$/.test(sourceFingerprint)) {
    errors.push('Expected sourceFingerprint matching "fp-<8-hex-chars>".');
  } else if (targetOpportunity !== undefined) {
    const expectedFingerprint = computeOpportunitySourceFingerprint(targetOpportunity);
    if (sourceFingerprint !== expectedFingerprint) {
      errors.push(
        `Stale or mismatched sourceFingerprint "${sourceFingerprint}" (expected "${expectedFingerprint}" for current "${targetOpportunity.id}" guidelines). Please regenerate the translation from the latest prompt.`,
      );
    }
  }

  const translatorAgent = raw['translatorAgent'];
  if (
    typeof translatorAgent !== 'string' ||
    translatorAgent.trim() === '' ||
    translatorAgent.length > 120
  ) {
    errors.push('Expected a non-empty translatorAgent string (<= 120 chars).');
  }

  const translatedAt = raw['translatedAt'];
  if (typeof translatedAt !== 'string' || !isIsoInstant(translatedAt)) {
    errors.push('Expected translatedAt to be a valid ISO 8601 instant.');
  }

  if (raw['manuscriptTextIncluded'] !== false) {
    errors.push('Translation package must attest manuscriptTextIncluded: false.');
  }

  const tr = raw['translation'];
  if (!isRecord(tr)) {
    errors.push('Expected a "translation" object.');
    return { ok: false, errors };
  }

  for (const key of Object.keys(tr)) {
    if (!ALLOWED_TRANSLATION_KEYS.has(key)) {
      errors.push(`Unexpected translation key "${key}" is not allowed.`);
    }
  }

  const title = tr['title'];
  if (typeof title !== 'string' || title.trim() === '' || title.length > 240) {
    errors.push('Expected non-empty translation.title (<= 240 chars).');
  }

  const summary = tr['submissionRequirementsSummary'];
  if (typeof summary !== 'string' || summary.trim() === '' || summary.length > 2000) {
    errors.push('Expected non-empty translation.submissionRequirementsSummary (<= 2000 chars).');
  }

  const rights = tr['rightsSummary'];
  if (typeof rights !== 'string' || rights.trim() === '' || rights.length > 1000) {
    errors.push('Expected non-empty translation.rightsSummary (<= 1000 chars).');
  }

  const aiSummary = tr['aiPolicySummary'];
  if (
    aiSummary !== undefined &&
    (typeof aiSummary !== 'string' || aiSummary.trim() === '' || aiSummary.length > 1000)
  ) {
    errors.push('When provided, translation.aiPolicySummary must be a non-empty string.');
  }

  const validSourceIds =
    targetOpportunity !== undefined
      ? new Set(targetOpportunity.evidence.map((ev) => ev.sourceId))
      : undefined;

  const excerptsRaw = tr['evidenceExcerpts'];
  const evidenceExcerpts: Record<string, string> = {};
  if (!isRecord(excerptsRaw)) {
    errors.push('Expected translation.evidenceExcerpts object.');
  } else {
    for (const [k, v] of Object.entries(excerptsRaw)) {
      if (validSourceIds !== undefined && !validSourceIds.has(k)) {
        errors.push(
          `evidenceExcerpts contains unknown sourceId "${k}" which does not exist on opportunity "${targetOpportunity!.id}".`,
        );
        continue;
      }
      if (typeof v !== 'string' || v.trim() === '' || v.length > 1000) {
        errors.push(`Expected non-empty string for evidenceExcerpts["${k}"].`);
      } else {
        evidenceExcerpts[k] = v.trim();
      }
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    value: {
      schema: OPPORTUNITY_TRANSLATION_SCHEMA_VERSION,
      opportunityId: opportunityId as string,
      locale: 'zh-CN',
      sourceUrl: sourceUrl as string,
      sourceFingerprint: sourceFingerprint as string,
      translatorAgent: (translatorAgent as string).trim(),
      translatedAt: translatedAt as string,
      manuscriptTextIncluded: false,
      translation: {
        title: (title as string).trim(),
        submissionRequirementsSummary: (summary as string).trim(),
        rightsSummary: (rights as string).trim(),
        ...(typeof aiSummary === 'string' ? { aiPolicySummary: aiSummary.trim() } : {}),
        evidenceExcerpts,
      },
    },
  };
}

export function packageToTranslationEntry(
  pkg: OpportunityTranslationPackage,
): OpportunityTranslationEntry {
  return {
    opportunityId: pkg.opportunityId,
    locale: 'zh-CN',
    title: pkg.translation.title,
    submissionRequirementsSummary: pkg.translation.submissionRequirementsSummary,
    rightsSummary: pkg.translation.rightsSummary,
    ...(pkg.translation.aiPolicySummary !== undefined
      ? { aiPolicySummary: pkg.translation.aiPolicySummary }
      : {}),
    evidenceExcerpts: pkg.translation.evidenceExcerpts,
    sourceKind: 'user_agent',
    translatorAgent: pkg.translatorAgent,
    translatedAt: pkg.translatedAt,
    sourceFingerprint: pkg.sourceFingerprint,
  };
}

/**
 * Validate that a user-configured BYOK router endpoint uses HTTPS or loopback.
 */
export function isSafeByokEndpoint(rawUrl: string): boolean {
  const parsed = parseHttpUrl(rawUrl.trim());
  if (parsed === undefined) return false;
  if (parsed.protocol === 'https:') return isStrictHttpsUrl(rawUrl.trim());
  return (
    parsed.protocol === 'http:' &&
    (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
  );
}

/**
 * Extract a JSON object from an LLM response (handling optional ```json fences).
 */
export function extractJsonObjectFromAgentReply(text: string): unknown {
  const trimmed = text.trim();
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(trimmed);
  const candidate = fenced !== null && fenced[1] !== undefined ? fenced[1].trim() : trimmed;
  return JSON.parse(candidate);
}

function sanitizeByokErrorMessage(rawMessage: string, apiKey: string, userText?: string): string {
  const trimmedKey = apiKey.trim();
  if (trimmedKey !== '' && rawMessage.includes(trimmedKey)) {
    return 'Failed to reach BYOK Agent router (sensitive details redacted).';
  }
  if (userText !== undefined && userText.trim().length >= 16) {
    const sample = userText.trim().slice(0, 32);
    if (rawMessage.includes(sample)) {
      return 'Failed to reach BYOK Agent router (request body redacted).';
    }
  }
  return rawMessage.length > 180
    ? 'Failed to reach BYOK Agent router. Check your endpoint, network, and CORS settings.'
    : rawMessage;
}

/**
 * Call a user-provided OpenAI-compatible BYOK Agent endpoint to translate
 * official submission guidelines. API key is sent strictly via the
 * Authorization header (never URL, logs, or storage), and errors are sanitized.
 */
export async function callByokAgentForText(input: {
  readonly endpointUrl: string;
  readonly model: string;
  readonly apiKey: string;
  readonly prompt: string;
  readonly fetchImpl?: typeof fetch;
}): Promise<
  { readonly ok: true; readonly content: string } | { readonly ok: false; readonly error: string }
> {
  if (!isSafeByokEndpoint(input.endpointUrl)) {
    return {
      ok: false,
      error:
        'BYOK router URL must use HTTPS (with a valid domain) or http://localhost / 127.0.0.1.',
    };
  }
  if (input.model.trim() === '') {
    return { ok: false, error: 'Model name is required.' };
  }

  const doFetch = input.fetchImpl ?? fetch;
  try {
    const response = await doFetch(input.endpointUrl.trim(), {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(input.apiKey.trim() !== '' ? { Authorization: `Bearer ${input.apiKey.trim()}` } : {}),
      },
      body: JSON.stringify({
        model: input.model.trim(),
        temperature: 0.1,
        messages: [
          {
            role: 'system',
            content:
              'You are a precise literary submission translator. Follow the provided glossary strictly and never fabricate rules or numbers.',
          },
          { role: 'user', content: input.prompt },
        ],
      }),
    });

    if (!response.ok) {
      return {
        ok: false,
        error: `Agent router returned HTTP ${response.status}. Check your endpoint, model, and API key.`,
      };
    }

    const payload = (await response.json()) as {
      readonly choices?: readonly { readonly message?: { readonly content?: string } }[];
    };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.trim() === '') {
      return { ok: false, error: 'Agent router returned an empty completion.' };
    }
    return { ok: true, content };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Failed to reach BYOK Agent router.';
    return {
      ok: false,
      error: sanitizeByokErrorMessage(rawMsg, input.apiKey, input.prompt),
    };
  }
}

export interface ExternalByokConsent {
  readonly confirmedPublicGuidelines: boolean;
  readonly confirmedTextFingerprint: string;
  readonly confirmedEndpointUrl: string;
}

/**
 * Guarded BYOK call for the External Submission Page Assistant.
 * Refuses to invoke `fetch` unless the user has explicitly confirmed that the
 * exact pasted text (matched by deterministic fingerprint) is public publisher
 * submission guidelines (not personal manuscript text) for the exact target endpoint.
 */
export async function callByokAgentForExternalGuidelines(input: {
  readonly endpointUrl: string;
  readonly model: string;
  readonly apiKey: string;
  readonly rawGuidelinesText: string;
  readonly sourceUrl?: string;
  readonly consent: ExternalByokConsent;
  readonly fetchImpl?: typeof fetch;
}): Promise<
  { readonly ok: true; readonly content: string } | { readonly ok: false; readonly error: string }
> {
  const trimmedText = input.rawGuidelinesText.trim();
  if (trimmedText === '') {
    return { ok: false, error: 'Paste official submission guidelines text before translating.' };
  }

  const currentFingerprint = computeTextFingerprint(trimmedText);
  if (
    !input.consent.confirmedPublicGuidelines ||
    input.consent.confirmedTextFingerprint !== currentFingerprint ||
    input.consent.confirmedEndpointUrl !== input.endpointUrl.trim()
  ) {
    return {
      ok: false,
      error:
        'Pre-send confirmation required: confirm the exact pasted text is public submission guidelines (not a personal manuscript) for the current BYOK endpoint before sending.',
    };
  }

  const prompt = buildExternalPageTranslationPrompt(trimmedText, input.sourceUrl);
  return callByokAgentForText({
    endpointUrl: input.endpointUrl,
    model: input.model,
    apiKey: input.apiKey,
    prompt,
    ...(input.fetchImpl !== undefined ? { fetchImpl: input.fetchImpl } : {}),
  });
}

const ALLOWED_STORED_ENTRY_KEYS = new Set([
  'opportunityId',
  'locale',
  'title',
  'submissionRequirementsSummary',
  'rightsSummary',
  'aiPolicySummary',
  'evidenceExcerpts',
  'sourceKind',
  'translatorAgent',
  'translatedAt',
  'sourceFingerprint',
]);

/**
 * Strictly validate a single persisted `OpportunityTranslationEntry` recovered
 * from localStorage without any unsafe type assertion. Returns `null` for any
 * malformed, incomplete, mismatched, or manuscript-contaminated record.
 */
export function validateStoredTranslationEntry(
  storageKey: string,
  raw: unknown,
): OpportunityTranslationEntry | null {
  if (!isRecord(raw) || storageKey.trim() === '') return null;

  try {
    assertNoManuscriptInExport(raw);
  } catch {
    return null;
  }

  for (const key of Object.keys(raw)) {
    if (!ALLOWED_STORED_ENTRY_KEYS.has(key)) {
      return null;
    }
  }

  const opportunityId = raw['opportunityId'];
  if (typeof opportunityId !== 'string' || opportunityId !== storageKey) {
    return null;
  }

  if (raw['locale'] !== 'zh-CN') return null;
  if (raw['sourceKind'] !== 'user_agent') return null;

  const title = raw['title'];
  if (typeof title !== 'string' || title.trim() === '' || title.length > 240) {
    return null;
  }

  const summary = raw['submissionRequirementsSummary'];
  if (typeof summary !== 'string' || summary.trim() === '' || summary.length > 2000) {
    return null;
  }

  const rights = raw['rightsSummary'];
  if (typeof rights !== 'string' || rights.trim() === '' || rights.length > 1000) {
    return null;
  }

  const aiSummary = raw['aiPolicySummary'];
  if (
    aiSummary !== undefined &&
    (typeof aiSummary !== 'string' || aiSummary.trim() === '' || aiSummary.length > 1000)
  ) {
    return null;
  }

  const translatorAgent = raw['translatorAgent'];
  if (
    typeof translatorAgent !== 'string' ||
    translatorAgent.trim() === '' ||
    translatorAgent.length > 120
  ) {
    return null;
  }

  const translatedAt = raw['translatedAt'];
  if (typeof translatedAt !== 'string' || !isIsoInstant(translatedAt)) {
    return null;
  }

  const sourceFingerprint = raw['sourceFingerprint'];
  if (typeof sourceFingerprint !== 'string' || !/^fp-[0-9a-f]{8}$/.test(sourceFingerprint)) {
    return null;
  }

  const excerptsRaw = raw['evidenceExcerpts'];
  if (!isRecord(excerptsRaw)) return null;
  const evidenceExcerpts: Record<string, string> = {};
  for (const [k, v] of Object.entries(excerptsRaw)) {
    if (k.trim() === '' || typeof v !== 'string' || v.trim() === '' || v.length > 1000) {
      return null;
    }
    evidenceExcerpts[k] = v.trim();
  }

  return {
    opportunityId,
    locale: 'zh-CN',
    title: title.trim(),
    submissionRequirementsSummary: summary.trim(),
    rightsSummary: rights.trim(),
    ...(typeof aiSummary === 'string' ? { aiPolicySummary: aiSummary.trim() } : {}),
    evidenceExcerpts,
    sourceKind: 'user_agent',
    translatorAgent: translatorAgent.trim(),
    translatedAt,
    sourceFingerprint,
  };
}

/**
 * Safely recover validated User-Agent translations from localStorage.
 *
 * Versioning policy:
 * - Current format: `{ version: 1, entries: Record<string, OpportunityTranslationEntry> }`.
 * - Backward-compatible v1 flat map (`Record<string, OpportunityTranslationEntry>`) is
 *   accepted only if no incompatible `version` field is present.
 * - Any unknown future `version !== 1` is ignored cleanly rather than silently reinterpreted.
 * - Corrupt individual entries are skipped without throwing or discarding other valid entries.
 */
export function loadUserAgentTranslations(): Readonly<Record<string, OpportunityTranslationEntry>> {
  if (typeof window === 'undefined' || window.localStorage === undefined) return {};
  try {
    const raw = window.localStorage.getItem(USER_TRANSLATIONS_STORAGE_KEY);
    if (raw === null || raw.trim() === '') return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!isRecord(parsed)) return {};

    let candidateMap: Record<string, unknown>;
    if ('version' in parsed) {
      if (parsed['version'] !== USER_TRANSLATIONS_STORAGE_VERSION || !isRecord(parsed['entries'])) {
        return {};
      }
      candidateMap = parsed['entries'];
    } else {
      candidateMap = parsed;
    }

    const out: Record<string, OpportunityTranslationEntry> = {};
    for (const [storageKey, item] of Object.entries(candidateMap)) {
      const validated = validateStoredTranslationEntry(storageKey, item);
      if (validated !== null) {
        out[storageKey] = validated;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function persistUserAgentTranslations(
  map: Readonly<Record<string, OpportunityTranslationEntry>>,
): void {
  if (typeof window === 'undefined' || window.localStorage === undefined) return;
  try {
    window.localStorage.setItem(
      USER_TRANSLATIONS_STORAGE_KEY,
      JSON.stringify({
        version: USER_TRANSLATIONS_STORAGE_VERSION,
        entries: map,
      }),
    );
  } catch {
    // Ignore storage quota errors gracefully.
  }
}
