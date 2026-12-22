import Ajv2020 from 'ajv/dist/2020';
import { afterEach, describe, expect, it, vi } from 'vitest';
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
import type { OpportunityTranslationEntry } from './types';
import {
  OPPORTUNITY_TRANSLATION_JSON_SCHEMA,
  OPPORTUNITY_TRANSLATION_SCHEMA_VERSION,
  USER_TRANSLATIONS_STORAGE_KEY,
  USER_TRANSLATIONS_STORAGE_VERSION,
  buildAgentTranslationPrompt,
  buildExternalPageTranslationPrompt,
  callByokAgentForExternalGuidelines,
  callByokAgentForText,
  computeOpportunitySourceFingerprint,
  computeTextFingerprint,
  extractJsonObjectFromAgentReply,
  isSafeByokEndpoint,
  loadUserAgentTranslations,
  packageToTranslationEntry,
  persistUserAgentTranslations,
  validateOpportunityTranslationPackage,
  validateStoredTranslationEntry,
} from './translationBridge';

afterEach(() => {
  vi.restoreAllMocks();
});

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

  it('keeps EN and zh-CN translator privacy disclosures accurate and consistent', () => {
    const enSub = EN_MESSAGES['translator.subtitle'];
    const zhSub = ZH_CN_MESSAGES['translator.subtitle'];

    // Must not claim absolute "never uploads manuscript" across the entire Translator Hub
    expect(zhSub).not.toContain('全程绝不上传你的手稿正文');

    // Both locales must clearly distinguish local Word Counter vs. user-pasted External Assistant + memory-only Authorization header
    expect(enSub).toContain('Word Counter');
    expect(enSub).toContain('External Submission Page Assistant');
    expect(enSub).toContain('cannot automatically detect');
    expect(enSub).toContain('Authorization');
    expect(enSub).toContain('localStorage');

    expect(zhSub).toContain('Word Counter');
    expect(zhSub).toContain('外部投稿指南翻译助手');
    expect(zhSub).toContain('无法自动识别');
    expect(zhSub).toContain('Authorization');
    expect(zhSub).toContain('localStorage');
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

  it('falls back safely when User-Agent translation is stale, preserves saved record, and recovers on fresh re-import', () => {
    const real = loadRealCatalog();
    expect(real.ok).toBe(true);
    if (!real.ok) return;
    const opp = real.value.opportunities[0]!;
    const curated = CURATED_CATALOG_ZH[opp.id]!;
    const firstEv = opp.evidence[0]!;
    const canonicalEnglishTitle = opp.title;
    const canonicalRights = opp.rightsSummary;

    const enView = resolveLocalizedOpportunity(opp, 'en', {});
    expect(enView.sourceKind).toBe('original_en');
    expect(enView.title).toBe(canonicalEnglishTitle);
    expect(enView.isStale).toBe(false);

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
        evidenceExcerpts: {
          [firstEv.sourceId]: '自定义 Agent 证据译文',
        },
      },
    });

    // 1. Matching fingerprint -> User-Agent translation displays normally
    const zhAgentFresh = resolveLocalizedOpportunity(opp, 'zh-CN', { [opp.id]: freshOverride });
    expect(zhAgentFresh.sourceKind).toBe('user_agent');
    expect(zhAgentFresh.isStale).toBe(false);
    expect(zhAgentFresh.title).toBe('自定义 Agent 译名');
    expect(zhAgentFresh.rightsSummary).toBe('自定义 Agent 版权摘要');
    expect(zhAgentFresh.evidenceExcerpts[firstEv.sourceId]).toBe('自定义 Agent 证据译文');

    // 2. Mismatched fingerprint WITH curated builtin -> falls back to curated ZH, NEVER shows stale text as primary
    const staleOverride = {
      ...freshOverride,
      title: '过期 Agent 译名（不得展示）',
      submissionRequirementsSummary: '过期投稿要求（不得展示）',
      rightsSummary: '过期版权条款（不得展示）',
      evidenceExcerpts: { [firstEv.sourceId]: '过期证据译文（不得展示）' },
      sourceFingerprint: 'fp-00000000',
    };
    const storeWithStale: Record<string, OpportunityTranslationEntry> = {
      [opp.id]: staleOverride,
    };
    const zhAgentStaleCurated = resolveLocalizedOpportunity(opp, 'zh-CN', storeWithStale);
    expect(zhAgentStaleCurated.sourceKind).toBe('curated_builtin');
    expect(zhAgentStaleCurated.isStale).toBe(true);
    expect(zhAgentStaleCurated.staleUserAgent?.translatorAgent).toBe(
      'Claude-3.7-Sonnet (User Agent)',
    );
    expect(zhAgentStaleCurated.title).toBe(curated.title);
    expect(zhAgentStaleCurated.title).not.toContain('过期 Agent 译名');
    expect(zhAgentStaleCurated.submissionRequirementsSummary).toBe(
      curated.submissionRequirementsSummary,
    );
    expect(zhAgentStaleCurated.rightsSummary).toBe(curated.rightsSummary);
    expect(zhAgentStaleCurated.evidenceExcerpts[firstEv.sourceId]).toBe(
      curated.evidenceExcerpts[firstEv.sourceId],
    );
    // Saved stale record must NOT be deleted by fallback resolution
    expect(storeWithStale[opp.id]).toBe(staleOverride);

    // 3. Mismatched fingerprint WITHOUT curated builtin -> falls back to canonical English original
    const uncuratedOpp = { ...opp, id: 'custom-uncurated-journal' };
    const uncuratedStale = {
      ...staleOverride,
      opportunityId: uncuratedOpp.id,
    };
    const uncuratedStore: Record<string, typeof uncuratedStale> = {
      [uncuratedOpp.id]: uncuratedStale,
    };
    const zhAgentStaleEnglish = resolveLocalizedOpportunity(uncuratedOpp, 'zh-CN', uncuratedStore);
    expect(zhAgentStaleEnglish.sourceKind).toBe('original_en');
    expect(zhAgentStaleEnglish.isStale).toBe(true);
    expect(zhAgentStaleEnglish.title).toBe(uncuratedOpp.title);
    expect(zhAgentStaleEnglish.submissionRequirementsSummary).toBe(
      uncuratedOpp.submissionRequirementsSummary,
    );
    expect(zhAgentStaleEnglish.rightsSummary).toBe(uncuratedOpp.rightsSummary);
    expect(zhAgentStaleEnglish.evidenceExcerpts[firstEv.sourceId]).toBe(firstEv.excerpt);
    expect(uncuratedStore[uncuratedOpp.id]).toBe(uncuratedStale);

    // 4. Re-importing a valid fresh translation restores active user_agent display
    storeWithStale[opp.id] = freshOverride;
    const zhRecovered = resolveLocalizedOpportunity(opp, 'zh-CN', storeWithStale);
    expect(zhRecovered.sourceKind).toBe('user_agent');
    expect(zhRecovered.isStale).toBe(false);
    expect(zhRecovered.title).toBe('自定义 Agent 译名');

    // 5. Canonical English opportunity fields remain completely untouched
    expect(opp.title).toBe(canonicalEnglishTitle);
    expect(opp.rightsSummary).toBe(canonicalRights);
  });
});

describe('Agent Translation Bridge — Source Binding & Schema Contract', () => {
  function getTwoRealOpportunities() {
    const real = loadRealCatalog();
    expect(real.ok).toBe(true);
    if (!real.ok) throw new Error('realCatalog failed to load');
    return {
      oppA: real.value.opportunities[0]!,
      oppB: real.value.opportunities[1]!,
    };
  }

  function makeValidPackage(opp: ReturnType<typeof getTwoRealOpportunities>['oppA']) {
    const firstEv = opp.evidence[0]!;
    return {
      schema: OPPORTUNITY_TRANSLATION_SCHEMA_VERSION,
      opportunityId: opp.id,
      locale: 'zh-CN' as const,
      sourceUrl: opp.officialSubmissionUrl,
      sourceFingerprint: computeOpportunitySourceFingerprint(opp),
      translatorAgent: 'User Local Agent',
      translatedAt: '2026-12-22T14:00:00Z',
      manuscriptTextIncluded: false as const,
      translation: {
        title: `${opp.publisher} — Agent 精译`,
        submissionRequirementsSummary: '由用户 Agent 生成的中文摘要。',
        rightsSummary: '由用户 Agent 生成的版权摘要。',
        evidenceExcerpts: {
          [firstEv.sourceId]: '对应官方证据的精准中文译文。',
        },
      },
    };
  }

  it('passes Ajv Draft 2020-12 and runtime source binding for matching opportunity, URL, fingerprint, and evidence IDs', () => {
    const { oppA } = getTwoRealOpportunities();
    const ajv = new Ajv2020({ strict: false });
    const validateSchema = ajv.compile(OPPORTUNITY_TRANSLATION_JSON_SCHEMA);

    const validPkg = makeValidPackage(oppA);
    expect(validateSchema(validPkg)).toBe(true);
    const runtimeResult = validateOpportunityTranslationPackage(validPkg, oppA);
    expect(runtimeResult.ok).toBe(true);
  });

  it('rejects manuscript leakage in both schema and runtime validation', () => {
    const { oppA } = getTwoRealOpportunities();
    const ajv = new Ajv2020({ strict: false });
    const validateSchema = ajv.compile(OPPORTUNITY_TRANSLATION_JSON_SCHEMA);

    const leakedPkg = { ...makeValidPackage(oppA), manuscriptText: 'Chapter 1: Dark night...' };
    expect(validateSchema(leakedPkg)).toBe(false);
    const leakedRuntime = validateOpportunityTranslationPackage(leakedPkg, oppA);
    expect(leakedRuntime.ok).toBe(false);
  });

  it('rejects matching opportunityId when sourceUrl belongs to another publisher', () => {
    const { oppA, oppB } = getTwoRealOpportunities();
    const crossPublisherUrlPkg = {
      ...makeValidPackage(oppA),
      sourceUrl: oppB.officialSubmissionUrl,
    };
    const res = validateOpportunityTranslationPackage(crossPublisherUrlPkg, oppA);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.join(' ')).toContain('officialSubmissionUrl');
    }
  });

  it('rejects valid HTTPS sourceUrl that is not the canonical publisher URL', () => {
    const { oppA } = getTwoRealOpportunities();
    const forgedUrlPkg = {
      ...makeValidPackage(oppA),
      sourceUrl: 'https://spoofed-publisher.example.org/submissions',
    };
    const res = validateOpportunityTranslationPackage(forgedUrlPkg, oppA);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.join(' ')).toContain('officialSubmissionUrl');
    }
  });

  it('rejects stale/outdated sourceFingerprint so outdated packages cannot be applied as current', () => {
    const { oppA } = getTwoRealOpportunities();
    const stalePkg = {
      ...makeValidPackage(oppA),
      sourceFingerprint: 'fp-deadbeef',
    };
    const res = validateOpportunityTranslationPackage(stalePkg, oppA);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.join(' ')).toContain('Stale or mismatched sourceFingerprint');
    }
  });

  it('rejects evidenceExcerpts containing non-existent sourceId keys', () => {
    const { oppA } = getTwoRealOpportunities();
    const base = makeValidPackage(oppA);
    const badEvidencePkg = {
      ...base,
      translation: {
        ...base.translation,
        evidenceExcerpts: {
          ...base.translation.evidenceExcerpts,
          'ev-fabricated-nonexistent': '伪造的证据摘录',
        },
      },
    };
    const res = validateOpportunityTranslationPackage(badEvidencePkg, oppA);
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.errors.join(' ')).toContain('ev-fabricated-nonexistent');
    }
  });

  it('rejects mismatched opportunityId and non-HTTPS sourceUrl', () => {
    const { oppA, oppB } = getTwoRealOpportunities();
    const validForA = makeValidPackage(oppA);
    expect(validateOpportunityTranslationPackage(validForA, oppB).ok).toBe(false);

    const httpPkg = { ...validForA, sourceUrl: 'http://insecure.example.com/sub' };
    expect(validateOpportunityTranslationPackage(httpPkg, oppA).ok).toBe(false);
  });

  it('builds glossary-grounded prompts and parses fenced JSON replies', () => {
    const { oppA } = getTwoRealOpportunities();
    const prompt = buildAgentTranslationPrompt(oppA);
    expect(prompt).toContain(OPPORTUNITY_TRANSLATION_SCHEMA_VERSION);
    expect(prompt).toContain(oppA.id);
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
});

describe('localStorage structural validation & safe recovery', () => {
  function createMockStorage(initial?: string): Storage {
    const store = new Map<string, string>();
    if (initial !== undefined) {
      store.set(USER_TRANSLATIONS_STORAGE_KEY, initial);
    }
    return {
      get length() {
        return store.size;
      },
      clear: () => store.clear(),
      getItem: (k: string) => store.get(k) ?? null,
      key: (i: number) => Array.from(store.keys())[i] ?? null,
      removeItem: (k: string) => {
        store.delete(k);
      },
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
  }

  function validEntry(opportunityId: string) {
    return {
      opportunityId,
      locale: 'zh-CN' as const,
      title: `${opportunityId} 中文译名`,
      submissionRequirementsSummary: '合规的投稿摘要。',
      rightsSummary: '合规的版权摘要。',
      evidenceExcerpts: { 'ev-1': '合规证据译文' },
      sourceKind: 'user_agent' as const,
      translatorAgent: 'Local-Test-Agent',
      translatedAt: '2026-12-22T14:00:00Z',
      sourceFingerprint: 'fp-1234abcd',
    };
  }

  it('rejects incomplete, malformed, invalid-timestamp, or key-mismatched stored entries', () => {
    // Only title
    expect(validateStoredTranslationEntry('real-one-story', { title: 'Only title' })).toBeNull();

    // Missing evidenceExcerpts
    const missingExcerpts = { ...validEntry('real-one-story') } as Record<string, unknown>;
    delete missingExcerpts['evidenceExcerpts'];
    expect(validateStoredTranslationEntry('real-one-story', missingExcerpts)).toBeNull();

    // Invalid translatedAt
    expect(
      validateStoredTranslationEntry('real-one-story', {
        ...validEntry('real-one-story'),
        translatedAt: 'not-a-timestamp',
      }),
    ).toBeNull();

    // opportunityId mismatch with storage key
    expect(
      validateStoredTranslationEntry('real-one-story', validEntry('real-uncanny-magazine')),
    ).toBeNull();

    // Valid entry succeeds
    const ok = validateStoredTranslationEntry('real-one-story', validEntry('real-one-story'));
    expect(ok).not.toBeNull();
    expect(ok?.title).toBe('real-one-story 中文译名');
  });

  it('recovers valid records while safely skipping corrupt ones and preserves siblings on delete', () => {
    const payload = JSON.stringify({
      version: USER_TRANSLATIONS_STORAGE_VERSION,
      entries: {
        'real-one-story': validEntry('real-one-story'),
        'real-corrupt-title-only': { title: 'Broken' },
        'real-corrupt-bad-date': {
          ...validEntry('real-corrupt-bad-date'),
          translatedAt: '2026-99-99',
        },
        'real-mismatch-key': validEntry('real-other-id'),
        'real-rattle': validEntry('real-rattle'),
      },
    });

    const mockStorage = createMockStorage(payload);
    vi.stubGlobal('window', { localStorage: mockStorage });

    const loaded = loadUserAgentTranslations();
    expect(Object.keys(loaded).sort()).toEqual(['real-one-story', 'real-rattle']);
    expect(loaded['real-one-story']?.title).toBe('real-one-story 中文译名');

    // Deleting one record preserves the other valid record
    const remaining = { ...loaded };
    delete remaining['real-one-story'];
    persistUserAgentTranslations(remaining);

    const reloaded = loadUserAgentTranslations();
    expect(Object.keys(reloaded)).toEqual(['real-rattle']);

    // Unknown future storage version is safely ignored
    mockStorage.setItem(
      USER_TRANSLATIONS_STORAGE_KEY,
      JSON.stringify({ version: 99, entries: { 'real-rattle': validEntry('real-rattle') } }),
    );
    expect(loadUserAgentTranslations()).toEqual({});

    vi.unstubAllGlobals();
  });
});

describe('BYOK network boundary & pre-send confirmation (mock fetch)', () => {
  it('enforces HTTPS or localhost on BYOK endpoints', () => {
    expect(isSafeByokEndpoint('https://api.openai.com/v1/chat/completions')).toBe(true);
    expect(isSafeByokEndpoint('http://localhost:11434/v1/chat/completions')).toBe(true);
    expect(isSafeByokEndpoint('http://127.0.0.1:8080/v1/chat/completions')).toBe(true);
    expect(isSafeByokEndpoint('http://evil.example.com/v1/chat/completions')).toBe(false);
    expect(isSafeByokEndpoint('javascript:alert(1)')).toBe(false);
  });

  it('refuses to call fetch when external guidelines are unconfirmed or edited after confirmation', async () => {
    const fetchSpy = vi.fn();
    const endpoint = 'http://localhost:11434/v1/chat/completions';
    const textA = 'We accept simultaneous submissions up to 5,000 words.';
    const textB = 'Chapter 1: Accidental manuscript pasted after confirmation.';

    // 1. Unconfirmed -> zero fetch calls
    const resUnconfirmed = await callByokAgentForExternalGuidelines({
      endpointUrl: endpoint,
      model: 'qwen2.5',
      apiKey: 'sk-test-secret-12345',
      rawGuidelinesText: textA,
      consent: {
        confirmedPublicGuidelines: false,
        confirmedTextFingerprint: computeTextFingerprint(textA),
        confirmedEndpointUrl: endpoint,
      },
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });
    expect(resUnconfirmed.ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();

    // 2. Confirmed textA, then text changed to textB -> old confirmation invalidated -> zero fetch calls
    const resEdited = await callByokAgentForExternalGuidelines({
      endpointUrl: endpoint,
      model: 'qwen2.5',
      apiKey: 'sk-test-secret-12345',
      rawGuidelinesText: textB,
      consent: {
        confirmedPublicGuidelines: true,
        confirmedTextFingerprint: computeTextFingerprint(textA),
        confirmedEndpointUrl: endpoint,
      },
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });
    expect(resEdited.ok).toBe(false);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('sends only expected prompt with API key strictly in Authorization header and sanitizes errors', async () => {
    const endpoint = 'https://router.example.org/v1/chat/completions';
    const apiKey = 'sk-super-secret-byok-key-999';
    const guidelinesText = 'Short fiction up to 6,000 words. Simultaneous submissions welcome.';
    const wordCounterManuscriptSentinel = 'SECRET_MANUSCRIPT_FROM_WORD_COUNTER_NEVER_SENT';

    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        choices: [{ message: { content: '翻译结果：6,000 词以内，允许一稿多投。' } }],
      }),
    });

    const result = await callByokAgentForExternalGuidelines({
      endpointUrl: endpoint,
      model: 'gpt-4o-mini',
      apiKey,
      rawGuidelinesText: guidelinesText,
      sourceUrl: 'https://journal.example.org/submit',
      consent: {
        confirmedPublicGuidelines: true,
        confirmedTextFingerprint: computeTextFingerprint(guidelinesText),
        confirmedEndpointUrl: endpoint,
      },
      fetchImpl: fetchSpy as unknown as typeof fetch,
    });

    expect(result.ok).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const [calledUrl, calledInit] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(calledUrl).toBe(endpoint);
    expect(calledUrl).not.toContain(apiKey);

    const headers = calledInit.headers as Record<string, string>;
    expect(headers['Authorization']).toBe(`Bearer ${apiKey}`);

    const bodyStr = String(calledInit.body);
    expect(bodyStr).toContain(guidelinesText);
    expect(bodyStr).not.toContain(apiKey);
    expect(bodyStr).not.toContain(wordCounterManuscriptSentinel);

    // Error path must not leak API key or pasted user text
    const failingFetch = vi
      .fn()
      .mockRejectedValue(new Error(`Network error with ${apiKey} and ${guidelinesText}`));
    const errRes = await callByokAgentForText({
      endpointUrl: endpoint,
      model: 'gpt-4o-mini',
      apiKey,
      prompt: guidelinesText,
      fetchImpl: failingFetch as unknown as typeof fetch,
    });
    expect(errRes.ok).toBe(false);
    if (!errRes.ok) {
      expect(errRes.error).not.toContain(apiKey);
      expect(errRes.error).not.toContain(guidelinesText);
    }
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
