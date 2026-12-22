import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { Opportunity } from '../domain/opportunity';
import { CURATED_CATALOG_ZH } from './catalogZh';
import { translateMessage, type MessageKey } from './messages';
import {
  computeOpportunitySourceFingerprint,
  loadUserAgentTranslations,
  persistUserAgentTranslations,
} from './translationBridge';
import type { Locale, LocalizedOpportunityView, OpportunityTranslationEntry } from './types';

export const LOCALE_STORAGE_KEY = 'wavehunter.locale.v1';

export function loadInitialLocale(): Locale {
  if (typeof window === 'undefined' || window.localStorage === undefined) {
    return 'en';
  }
  try {
    const stored = window.localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === 'zh-CN' || stored === 'en') {
      return stored;
    }
  } catch {
    // Ignore storage read errors.
  }
  return 'en';
}

export interface I18nContextValue {
  readonly locale: Locale;
  readonly setLocale: (next: Locale) => void;
  readonly t: (key: MessageKey) => string;
  readonly userTranslations: Readonly<Record<string, OpportunityTranslationEntry>>;
  readonly saveAgentTranslation: (entry: OpportunityTranslationEntry) => void;
  readonly removeAgentTranslation: (opportunityId: string) => void;
  readonly clearAgentTranslations: () => void;
  readonly getLocalizedOpportunity: (opportunity: Opportunity) => LocalizedOpportunityView;
}

const I18nContext = createContext<I18nContextValue | null>(null);

function buildOriginalEnglishView(
  opportunity: Opportunity,
  staleMeta?: {
    readonly isStale: true;
    readonly staleUserAgent: {
      readonly translatorAgent: string;
      readonly translatedAt: string;
    };
  },
): LocalizedOpportunityView {
  const excerpts: Record<string, string> = {};
  for (const ev of opportunity.evidence) {
    if (ev.excerpt !== undefined) {
      excerpts[ev.sourceId] = ev.excerpt;
    }
  }
  return {
    title: opportunity.title,
    submissionRequirementsSummary: opportunity.submissionRequirementsSummary,
    rightsSummary: opportunity.rightsSummary,
    ...(opportunity.aiPolicy.summary !== undefined
      ? { aiPolicySummary: opportunity.aiPolicy.summary }
      : {}),
    evidenceExcerpts: excerpts,
    sourceKind: 'original_en',
    isStale: staleMeta?.isStale ?? false,
    ...(staleMeta !== undefined ? { staleUserAgent: staleMeta.staleUserAgent } : {}),
  };
}

function buildCuratedChineseView(
  opportunity: Opportunity,
  curated: OpportunityTranslationEntry,
  staleMeta?: {
    readonly isStale: true;
    readonly staleUserAgent: {
      readonly translatorAgent: string;
      readonly translatedAt: string;
    };
  },
): LocalizedOpportunityView {
  const mergedExcerpts: Record<string, string> = {};
  for (const ev of opportunity.evidence) {
    const fromCurated = curated.evidenceExcerpts[ev.sourceId];
    if (fromCurated !== undefined) {
      mergedExcerpts[ev.sourceId] = fromCurated;
    } else if (ev.excerpt !== undefined) {
      mergedExcerpts[ev.sourceId] = ev.excerpt;
    }
  }
  return {
    title: curated.title,
    submissionRequirementsSummary: curated.submissionRequirementsSummary,
    rightsSummary: curated.rightsSummary,
    ...(curated.aiPolicySummary !== undefined
      ? { aiPolicySummary: curated.aiPolicySummary }
      : opportunity.aiPolicy.summary !== undefined
        ? { aiPolicySummary: opportunity.aiPolicy.summary }
        : {}),
    evidenceExcerpts: mergedExcerpts,
    sourceKind: 'curated_builtin',
    translatorAgent: curated.translatorAgent,
    translatedAt: curated.translatedAt,
    isStale: staleMeta?.isStale ?? false,
    ...(staleMeta !== undefined ? { staleUserAgent: staleMeta.staleUserAgent } : {}),
  };
}

export function resolveLocalizedOpportunity(
  opportunity: Opportunity,
  locale: Locale,
  userTranslations: Readonly<Record<string, OpportunityTranslationEntry>>,
): LocalizedOpportunityView {
  if (locale === 'en') {
    return buildOriginalEnglishView(opportunity);
  }

  const curated = CURATED_CATALOG_ZH[opportunity.id];
  const userAgent = userTranslations[opportunity.id];

  if (userAgent !== undefined) {
    const currentFingerprint = computeOpportunitySourceFingerprint(opportunity);
    const isStale = userAgent.sourceFingerprint !== currentFingerprint;

    if (isStale) {
      // Never serve stale User-Agent translation text as primary content.
      // Preserve the saved entry in storage while falling back to curated ZH or English original.
      const staleMeta = {
        isStale: true as const,
        staleUserAgent: {
          translatorAgent: userAgent.translatorAgent,
          translatedAt: userAgent.translatedAt,
        },
      };
      if (curated !== undefined) {
        return buildCuratedChineseView(opportunity, curated, staleMeta);
      }
      return buildOriginalEnglishView(opportunity, staleMeta);
    }

    const mergedExcerpts: Record<string, string> = {};
    for (const ev of opportunity.evidence) {
      const fromAgent = userAgent.evidenceExcerpts[ev.sourceId];
      const fromCurated = curated?.evidenceExcerpts[ev.sourceId];
      if (fromAgent !== undefined) {
        mergedExcerpts[ev.sourceId] = fromAgent;
      } else if (fromCurated !== undefined) {
        mergedExcerpts[ev.sourceId] = fromCurated;
      } else if (ev.excerpt !== undefined) {
        mergedExcerpts[ev.sourceId] = ev.excerpt;
      }
    }
    return {
      title: userAgent.title,
      submissionRequirementsSummary: userAgent.submissionRequirementsSummary,
      rightsSummary: userAgent.rightsSummary,
      ...(userAgent.aiPolicySummary !== undefined
        ? { aiPolicySummary: userAgent.aiPolicySummary }
        : curated?.aiPolicySummary !== undefined
          ? { aiPolicySummary: curated.aiPolicySummary }
          : opportunity.aiPolicy.summary !== undefined
            ? { aiPolicySummary: opportunity.aiPolicy.summary }
            : {}),
      evidenceExcerpts: mergedExcerpts,
      sourceKind: 'user_agent',
      translatorAgent: userAgent.translatorAgent,
      translatedAt: userAgent.translatedAt,
      isStale: false,
    };
  }

  if (curated !== undefined) {
    return buildCuratedChineseView(opportunity, curated);
  }

  return buildOriginalEnglishView(opportunity);
}

export function I18nProvider({
  children,
  initialLocale,
}: {
  readonly children: ReactNode;
  readonly initialLocale?: Locale;
}) {
  const [locale, setLocaleState] = useState<Locale>(() => initialLocale ?? loadInitialLocale());
  const [userTranslations, setUserTranslations] = useState<
    Readonly<Record<string, OpportunityTranslationEntry>>
  >(() => loadUserAgentTranslations());

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = locale;
    }
    if (typeof window !== 'undefined' && window.localStorage !== undefined) {
      try {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
      } catch {
        // Ignore storage write errors.
      }
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
  }, []);

  const t = useCallback((key: MessageKey) => translateMessage(locale, key), [locale]);

  const saveAgentTranslation = useCallback((entry: OpportunityTranslationEntry) => {
    setUserTranslations((prev) => {
      const next = { ...prev, [entry.opportunityId]: entry };
      persistUserAgentTranslations(next);
      return next;
    });
  }, []);

  const removeAgentTranslation = useCallback((opportunityId: string) => {
    setUserTranslations((prev) => {
      const next = { ...prev };
      delete next[opportunityId];
      persistUserAgentTranslations(next);
      return next;
    });
  }, []);

  const clearAgentTranslations = useCallback(() => {
    setUserTranslations({});
    persistUserAgentTranslations({});
  }, []);

  const getLocalizedOpportunity = useCallback(
    (opportunity: Opportunity) =>
      resolveLocalizedOpportunity(opportunity, locale, userTranslations),
    [locale, userTranslations],
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      setLocale,
      t,
      userTranslations,
      saveAgentTranslation,
      removeAgentTranslation,
      clearAgentTranslations,
      getLocalizedOpportunity,
    }),
    [
      locale,
      setLocale,
      t,
      userTranslations,
      saveAgentTranslation,
      removeAgentTranslation,
      clearAgentTranslations,
      getLocalizedOpportunity,
    ],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (ctx === null) {
    throw new Error('useI18n() must be used inside <I18nProvider>.');
  }
  return ctx;
}
