/**
 * Display helpers for opportunity fields. These normalize the domain model for
 * the UI and guarantee that unknown values are shown as unknown — never
 * fabricated, defaulted, or hidden.
 */

import type {
  AiPolicy,
  Deadline,
  OpportunityStatus,
  SimultaneousSubmissionPolicy,
  SubmissionFee,
  VerificationStatus,
  WordCountLimit,
} from '../domain/opportunity';
import type { Locale } from '../i18n/types';

export const UNKNOWN_LABEL = 'Unknown';
export const UNKNOWN_LABEL_ZH = '未知';

export function formatUnknown(locale: Locale = 'en'): string {
  return locale === 'zh-CN' ? UNKNOWN_LABEL_ZH : UNKNOWN_LABEL;
}

export function formatDeadline(deadline: Deadline, locale: Locale = 'en'): string {
  if (deadline.kind === 'unknown') {
    return formatUnknown(locale);
  }
  const date = new Date(deadline.at);
  if (Number.isNaN(date.getTime())) {
    return formatUnknown(locale);
  }
  return `${date.toISOString().slice(0, 10)} (${deadline.timezone})`;
}

export function formatWordCount(wordCount: WordCountLimit, locale: Locale = 'en'): string {
  if (wordCount.kind === 'unknown') {
    return formatUnknown(locale);
  }
  if (locale === 'zh-CN') {
    const min = wordCount.min === null ? '无下限' : `${wordCount.min.toLocaleString()}`;
    const max = wordCount.max === null ? '无上限' : `${wordCount.max.toLocaleString()}`;
    return `${min} – ${max} 词`;
  }
  const min = wordCount.min === null ? 'no min' : `${wordCount.min.toLocaleString()}`;
  const max = wordCount.max === null ? 'no max' : `${wordCount.max.toLocaleString()}`;
  return `${min} – ${max} words`;
}

export function formatFee(fee: SubmissionFee, locale: Locale = 'en'): string {
  if (fee.kind === 'unknown') {
    return formatUnknown(locale);
  }
  if (fee.amount === 0) {
    return locale === 'zh-CN' ? '免费' : 'Free';
  }
  return `${fee.currency} ${fee.amount.toFixed(2)}`;
}

export function formatAiPolicy(aiPolicy: AiPolicy, locale: Locale = 'en'): string {
  switch (aiPolicy.status) {
    case 'allowed':
      return locale === 'zh-CN' ? '允许' : 'Allowed';
    case 'disallowed':
      return locale === 'zh-CN' ? '禁止' : 'Disallowed';
    case 'conditional':
      return locale === 'zh-CN' ? '有条件允许' : 'Conditional';
    case 'unknown':
      return formatUnknown(locale);
    default: {
      // Exhaustiveness guard; unreachable if the union stays closed.
      const exhaustive: never = aiPolicy.status;
      return exhaustive;
    }
  }
}

export function formatPreviouslyPublished(
  value: { kind: 'known'; value: boolean } | { kind: 'unknown' },
  locale: Locale = 'en',
): string {
  if (value.kind === 'unknown') {
    return formatUnknown(locale);
  }
  if (locale === 'zh-CN') {
    return value.value ? '接受已发表作品（重印）' : '仅限未发表原创';
  }
  return value.value ? 'Previously published accepted' : 'Unpublished work required';
}

export function formatSimultaneous(
  value: SimultaneousSubmissionPolicy,
  locale: Locale = 'en',
): string {
  switch (value) {
    case 'allowed':
      return locale === 'zh-CN' ? '允许一稿多投' : 'allowed';
    case 'disallowed':
      return locale === 'zh-CN' ? '禁止一稿多投' : 'disallowed';
    case 'conditional':
      return locale === 'zh-CN' ? '有条件允许' : 'conditional';
    case 'unknown':
      return locale === 'zh-CN' ? UNKNOWN_LABEL_ZH : 'unknown';
    default: {
      const exhaustive: never = value;
      return exhaustive;
    }
  }
}

export function formatStatus(status: OpportunityStatus, locale: Locale = 'en'): string {
  if (locale === 'zh-CN') {
    switch (status) {
      case 'open':
        return '开放中';
      case 'closed':
        return '已关闭';
      case 'paused':
        return '已暂停';
      case 'unknown':
        return UNKNOWN_LABEL_ZH;
      default: {
        const exhaustive: never = status;
        return exhaustive;
      }
    }
  }
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function formatVerification(
  verification: VerificationStatus,
  locale: Locale = 'en',
): string {
  switch (verification) {
    case 'verified':
      return locale === 'zh-CN' ? '已核验' : 'Verified';
    case 'needs_review':
      return locale === 'zh-CN' ? '需人工复核' : 'Needs review';
    case 'stale':
      return locale === 'zh-CN' ? '证据已过期' : 'Stale';
    case 'disputed':
      return locale === 'zh-CN' ? '存在争议' : 'Disputed';
    default: {
      const exhaustive: never = verification;
      return exhaustive;
    }
  }
}

export function formatLastVerified(iso: string, locale: Locale = 'en'): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return formatUnknown(locale);
  }
  return date.toISOString().slice(0, 10);
}

/** A short human label for an opportunity type. */
export function formatType(type: string, locale: Locale = 'en'): string {
  if (locale === 'zh-CN') {
    const zhLabels: Record<string, string> = {
      magazine: '文学杂志',
      publisher: '出版社',
      contest: '文学奖/竞赛',
      anthology: '选集/合集',
      other: '其他',
    };
    return zhLabels[type] ?? type;
  }
  const labels: Record<string, string> = {
    magazine: 'Magazine',
    publisher: 'Publisher',
    contest: 'Contest',
    anthology: 'Anthology',
    other: 'Other',
  };
  return labels[type] ?? type;
}

/** Localize canonical genre slugs while preserving unfamiliar tags verbatim. */
export function formatGenre(genre: string, locale: Locale = 'en'): string {
  if (locale !== 'zh-CN') {
    return genre;
  }
  const zhGenres: Record<string, string> = {
    fiction: '小说',
    poetry: '诗歌',
    nonfiction: '非虚构',
    translation: '文学翻译',
    flash: '微小说',
    speculative: '推想文学',
    literary: '纯文学',
  };
  return zhGenres[genre] ?? genre;
}

export function formatSourceType(sourceType: string, locale: Locale = 'en'): string {
  if (locale !== 'zh-CN') {
    return sourceType;
  }
  const zhSourceTypes: Record<string, string> = {
    official_guidelines: '官方征稿指南',
    official_faq: '官方常见问题',
    official_submission_page: '官方投稿页',
    secondary_reference: '二手参考来源',
  };
  return zhSourceTypes[sourceType] ?? sourceType;
}
