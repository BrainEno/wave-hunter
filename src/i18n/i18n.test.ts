import Ajv2020 from 'ajv/dist/2020';
import { describe, expect, it } from 'vitest';
import { loadDemoCatalog } from '../data/demoCatalog';
import { loadRealCatalog } from '../data/realCatalog';
import {
  formatAiPolicy,
  formatFee,
  formatGenre,
  formatPreviouslyPublished,
  formatSimultaneous,
  formatSourceType,
  formatStatus,
  formatType,
  formatVerification,
  formatWordCount,
} from '../components/format';
import { CURATED_CATALOG_ZH } from './catalogZh';
import { formatGlossaryForAgentPrompt, LITERARY_TRANSLATION_GLOSSARY } from './glossary';
import { resolveLocalizedOpportunity } from './I18nContext';
import { EN_MESSAGES, ZH_CN_MESSAGES, translateMessage } from './messages';
import {
  OPPORTUNITY_TRANSLATION_JSON_SCHEMA,
  OPPORTUNITY_TRANSLATION_SCHEMA_VERSION,
  buildAgentTranslationPrompt,
  buildExternalPageTranslationPrompt,
  computeOpportunitySourceFingerprint,
  extractJsonObjectFromAgentReply,
  isSafeByokEndpoint,
  packageToTranslationEntry,
  validateOpportunityTranslationPackage,
} from './translationBridge';

describe('WaveHunter i18n message dictionaries', () => {
  it('maintains identical key sets across EN and zh-CN with non-empty values', () => {
    const enKeys = Object.keys(EN_MESSAGES).sort();
    const zhKeys = Object.keys(ZH_CN_MESSAGES).sort();
    expect(zhKeys).toEqual(enKeys);

    for (const key of enKeys) {
      expect(EN_MESSAGES[key as keyof typeof EN_MESSAGES].trim().length).toBeGreaterThan(0);
      expect(ZH_CN_MESSAGES[key as keyof typeof ZH_CN_MESSAGES].trim().length).toBeGreaterThan(0);
    }

    expect(translateMessage('en', 'tab.translator')).toBe('Agent Translator');
    expect(translateMessage('zh-CN', 'tab.translator')).toBe('Agent 翻译助手');
  });

  it('provides a complete literary publishing glossary', () => {
    expect(LITERARY_TRANSLATION_GLOSSARY.length).toBeGreaterThanOrEqual(14);
    const promptBlock = formatGlossaryForAgentPrompt();
    expect(promptBlock).toContain('First Serial Rights');
    expect(promptBlock).toContain('Simultaneous submissions');
  });
});

describe('Curated zh-CN catalog translations', () => {
  it('covers 100% of the 25 real publishers and every evidence sourceId', () => {
    const real = loadRealCatalog();
    expect(real.ok).toBe(true);
    if (!real.ok) return;

    expect(real.value.opportunities.length).toBe(25);
    for (const opp of real.value.opportunities) {
      const entry = CURATED_CATALOG_ZH[opp.id];
      expect(entry, `Missing zh-CN curated translation for ${opp.id}`).toBeDefined();
      if (entry === undefined) continue;

      expect(entry.title.trim().length).toBeGreaterThan(0);
      expect(entry.submissionRequirementsSummary.trim().length).toBeGreaterThan(0);
      expect(entry.rightsSummary.trim().length).toBeGreaterThan(0);

      for (const ev of opp.evidence) {
        if (ev.excerpt !== undefined) {
          expect(
            entry.evidenceExcerpts[ev.sourceId],
            `Missing zh-CN evidence excerpt for ${opp.id} / ${ev.sourceId}`,
          ).toBeDefined();
        }
      }
    }
  });

  it('covers 100% of the 8 synthetic demo fixtures', () => {
    const demo = loadDemoCatalog();
    expect(demo.ok).toBe(true);
    if (!demo.ok) return;

    expect(demo.value.opportunities.length).toBe(8);
    for (const opp of demo.value.opportunities) {
      const entry = CURATED_CATALOG_ZH[opp.id];
      expect(entry, `Missing zh-CN curated translation for ${opp.id}`).toBeDefined();
    }
  });

  it('resolves localized views and detects stale User-Agent overrides', () => {
    const real = loadRealCatalog();
    expect(real.ok).toBe(true);
    if (!real.ok) return;
    const opp = real.value.opportunities[0]!;

    const enView = resolveLocalizedOpportunity(opp, 'en', {});
    expect(enView.sourceKind).toBe('original_en');
    expect(enView.title).toBe(opp.title);

    const zhCurated = resolveLocalizedOpportunity(opp, 'zh-CN', {});
    expect(zhCurated.sourceKind).toBe('curated_builtin');
    expect(zhCurated.isStale).toBe(false);

    const fp = computeOpportunitySourceFingerprint(opp);
    const freshOverride = packageToTranslationEntry({
      schema: OPPORTUNITY_TRANSLATION_SCHEMA_VERSION,
      opportunityId: opp.id,
      locale: 'zh-CN',
      sourceUrl: opp.officialSubmissionUrl,
      sourceFingerprint: fp,
      translatorAgent: 'Claude-3.7-Sonnet (User Agent)',
      translatedAt: '2026-12-22T12:00:00Z',
      manuscriptTextIncluded: false,
      translation: {
        title: '自定义 Agent 译名',
        submissionRequirementsSummary: '自定义 Agent 投稿摘要',
        rightsSummary: '自定义 Agent 版权摘要',
        evidenceExcerpts: {},
      },
    });

    const zhAgentFresh = resolveLocalizedOpportunity(opp, 'zh-CN', { [opp.id]: freshOverride });
    expect(zhAgentFresh.sourceKind).toBe('user_agent');
    expect(zhAgentFresh.isStale).toBe(false);
    expect(zhAgentFresh.title).toBe('自定义 Agent 译名');

    const staleOverride = { ...freshOverride, sourceFingerprint: 'fnv1a-00000000' };
    const zhAgentStale = resolveLocalizedOpportunity(opp, 'zh-CN', { [opp.id]: staleOverride });
    expect(zhAgentStale.sourceKind).toBe('user_agent');
    expect(zhAgentStale.isStale).toBe(true);
  });
});

describe('Agent Translation Bridge (wavehunter-opportunity-translation/v1)', () => {
  it('validates schema contract with Ajv Draft 2020-12 and runtime fail-closed checks', () => {
    const real = loadRealCatalog();
    expect(real.ok).toBe(true);
    if (!real.ok) return;
    const opp = real.value.opportunities[0]!;

    const ajv = new Ajv2020({ strict: false });
    const validateSchema = ajv.compile(OPPORTUNITY_TRANSLATION_JSON_SCHEMA);

    const validPkg = {
      schema: OPPORTUNITY_TRANSLATION_SCHEMA_VERSION,
      opportunityId: opp.id,
      locale: 'zh-CN',
      sourceUrl: opp.officialSubmissionUrl,
      sourceFingerprint: computeOpportunitySourceFingerprint(opp),
      translatorAgent: 'User Local Agent',
      translatedAt: '2026-12-22T14:00:00Z',
      manuscriptTextIncluded: false,
      translation: {
        title: 'Uncanny Magazine — 推想小说（Agent 精译）',
        submissionRequirementsSummary: '由用户 Agent 生成的中文摘要。',
        rightsSummary: '由用户 Agent 生成的版权摘要。',
        evidenceExcerpts: {
          'ev-uncanny-status': 'Uncanny Magazine 目前暂停所有投稿。',
        },
      },
    };

    expect(validateSchema(validPkg)).toBe(true);
    const runtimeResult = validateOpportunityTranslationPackage(validPkg, opp.id);
    expect(runtimeResult.ok).toBe(true);

    // Reject manuscript leakage
    const leakedPkg = { ...validPkg, manuscriptText: 'Chapter 1: It was a dark night...' };
    expect(validateSchema(leakedPkg)).toBe(false);
    const leakedRuntime = validateOpportunityTranslationPackage(leakedPkg, opp.id);
    expect(leakedRuntime.ok).toBe(false);

    // Reject non-HTTPS sourceUrl
    const badUrlPkg = { ...validPkg, sourceUrl: 'http://insecure.example.com/sub' };
    const badUrlRuntime = validateOpportunityTranslationPackage(badUrlPkg, opp.id);
    expect(badUrlRuntime.ok).toBe(false);

    // Reject mismatched opportunityId
    const mismatchRuntime = validateOpportunityTranslationPackage(validPkg, 'real-one-story');
    expect(mismatchRuntime.ok).toBe(false);
  });

  it('builds glossary-grounded prompts and parses fenced JSON replies', () => {
    const real = loadRealCatalog();
    expect(real.ok).toBe(true);
    if (!real.ok) return;
    const opp = real.value.opportunities[0]!;

    const prompt = buildAgentTranslationPrompt(opp);
    expect(prompt).toContain(OPPORTUNITY_TRANSLATION_SCHEMA_VERSION);
    expect(prompt).toContain(opp.id);
    expect(prompt).toContain('First Serial Rights');

    const extPrompt = buildExternalPageTranslationPrompt(
      'We accept simultaneous submissions up to 5,000 words.',
      'https://example.org/submit',
    );
    expect(extPrompt).toContain('https://example.org/submit');
    expect(extPrompt).toContain('simultaneous submissions');

    const parsed = extractJsonObjectFromAgentReply('```json\n{"ok": true}\n```');
    expect(parsed).toEqual({ ok: true });
  });

  it('enforces HTTPS or localhost on BYOK endpoints', () => {
    expect(isSafeByokEndpoint('https://api.openai.com/v1/chat/completions')).toBe(true);
    expect(isSafeByokEndpoint('http://localhost:11434/v1/chat/completions')).toBe(true);
    expect(isSafeByokEndpoint('http://127.0.0.1:8080/v1/chat/completions')).toBe(true);
    expect(isSafeByokEndpoint('http://evil.example.com/v1/chat/completions')).toBe(false);
    expect(isSafeByokEndpoint('javascript:alert(1)')).toBe(false);
  });
});

describe('Chinese display formatters', () => {
  it('formats core domain enums and values accurately in zh-CN', () => {
    expect(formatStatus('open', 'zh-CN')).toBe('开放中');
    expect(formatStatus('closed', 'zh-CN')).toBe('已关闭');
    expect(formatVerification('verified', 'zh-CN')).toBe('已核验');
    expect(formatVerification('disputed', 'zh-CN')).toBe('存在争议');
    expect(formatFee({ kind: 'known', amount: 0, currency: 'USD' }, 'zh-CN')).toBe('免费');
    expect(formatWordCount({ kind: 'known', min: 1000, max: 5000 }, 'zh-CN')).toBe(
      '1,000 – 5,000 词',
    );
    expect(formatAiPolicy({ status: 'disallowed' }, 'zh-CN')).toBe('禁止');
    expect(formatSimultaneous('allowed', 'zh-CN')).toBe('允许一稿多投');
    expect(formatPreviouslyPublished({ kind: 'known', value: false }, 'zh-CN')).toBe(
      '仅限未发表原创',
    );
    expect(formatType('magazine', 'zh-CN')).toBe('文学杂志');
    expect(formatGenre('speculative', 'zh-CN')).toBe('推想文学');
    expect(formatSourceType('official_guidelines', 'zh-CN')).toBe('官方征稿指南');
  });
});
