/**
 * Deterministic Pre-Flight Readiness Checker combining:
 * - Opportunity verification & status
 * - Word count, genre, previously-published, and AI-disclosure alignment
 * - Live simultaneous-submission & rights exclusivity conflicts (Tracker)
 * - Rights risk posture (Rights Analyzer)
 * - Blind-reading & Standard Manuscript Format (Shunn) reminders
 */

import type { Opportunity } from '../domain/opportunity';
import { analyzeOpportunityRights } from '../rights/analyzer';
import { checkCandidateSubmissionSafety } from '../tracker/conflictEngine';
import type { TrackedWork, TrackerState } from '../tracker/types';
import type { PreflightCheckItem, PreflightReport } from './types';

export function buildSubmissionPreflight(
  work: TrackedWork,
  opportunity: Opportunity,
  trackerState: TrackerState,
  opportunitiesById: ReadonlyMap<string, Opportunity>,
  asOfIso: string,
): PreflightReport {
  const items: PreflightCheckItem[] = [];

  // 1. Opportunity open & verification status
  if (opportunity.status === 'closed' || opportunity.status === 'paused') {
    items.push({
      id: 'status-closed',
      severity: 'block',
      category: 'eligibility',
      titleEn: `Submission window is ${opportunity.status}`,
      titleZh: `投稿窗口当前为“${opportunity.status === 'closed' ? '已关闭' : '暂停'}”状态`,
      detailEn: `${opportunity.publisher} is currently marked ${opportunity.status}. Verify official page before preparing submission.`,
      detailZh: `${opportunity.publisher} 目前标记为${opportunity.status === 'closed' ? '关闭' : '暂停'}，请勿在非开放期内强行投稿。`,
    });
  } else if (opportunity.status === 'unknown' || opportunity.verificationStatus !== 'verified') {
    items.push({
      id: 'status-unverified',
      severity: 'warn',
      category: 'eligibility',
      titleEn: `Catalog verification status is "${opportunity.verificationStatus}"`,
      titleZh: `目录核验状态为“${opportunity.verificationStatus}”`,
      detailEn: 'Re-check the official guidelines URL directly before submitting.',
      detailZh: '投稿前请务必点开官方链接复核最新开放状态与要求。',
    });
  } else {
    items.push({
      id: 'status-open',
      severity: 'pass',
      category: 'eligibility',
      titleEn: 'Submission window verified open',
      titleZh: '投稿窗口已核验开放',
      detailEn: `${opportunity.publisher} is verified open as of ${opportunity.lastVerifiedAt.slice(0, 10)}.`,
      detailZh: `${opportunity.publisher} 已于 ${opportunity.lastVerifiedAt.slice(0, 10)} 核验处于开放状态。`,
    });
  }

  // 2. Genre fit
  const genreMatch = opportunity.genres.includes(work.genre);
  items.push({
    id: 'genre-fit',
    severity: genreMatch ? 'pass' : 'block',
    category: 'eligibility',
    titleEn: genreMatch ? `Genre matches (${work.genre})` : `Genre mismatch (${work.genre})`,
    titleZh: genreMatch ? `体裁匹配（${work.genre}）` : `体裁不匹配（${work.genre}）`,
    detailEn: genreMatch
      ? `Accepted genres include: ${opportunity.genres.join(', ')}.`
      : `Work genre is "${work.genre}", but ${opportunity.publisher} accepts: ${opportunity.genres.join(', ')}.`,
    detailZh: genreMatch
      ? `该刊接受体裁包含：${opportunity.genres.join('、')}。`
      : `你的作品体裁为 ${work.genre}，但 ${opportunity.publisher} 仅征集：${opportunity.genres.join('、')}。`,
  });

  // 3. Word count fit
  if (opportunity.wordCount.kind === 'unknown') {
    items.push({
      id: 'word-count-unknown',
      severity: 'warn',
      category: 'eligibility',
      titleEn: 'Word count limit is unknown',
      titleZh: '官方字数上限/下限未知',
      detailEn: `Your work is ${work.wordCount} words. Verify length rules on the official page.`,
      detailZh: `你的作品为 ${work.wordCount} 词，请核对官方页面确认字数要求。`,
    });
  } else {
    const min = opportunity.wordCount.min;
    const max = opportunity.wordCount.max;
    const tooShort = min !== null && work.wordCount < min;
    const tooLong = max !== null && work.wordCount > max;
    if (tooShort || tooLong) {
      items.push({
        id: 'word-count-out-of-bounds',
        severity: 'block',
        category: 'eligibility',
        titleEn: `Word count (${work.wordCount}) outside limit`,
        titleZh: `字数（${work.wordCount} 词）超出刊物要求范围`,
        detailEn: `Allowed range: ${min ?? 'no min'} – ${max ?? 'no max'} words.`,
        detailZh: `该刊允许字数范围：${min ?? '不限下限'} – ${max ?? '不限上限'} 词。`,
      });
    } else {
      items.push({
        id: 'word-count-ok',
        severity: 'pass',
        category: 'eligibility',
        titleEn: `Word count (${work.wordCount}) within bounds`,
        titleZh: `字数（${work.wordCount} 词）符合要求`,
        detailEn: `Fits within ${min ?? 'no min'} – ${max ?? 'no max'} words.`,
        detailZh: `符合 ${min ?? '不限下限'} – ${max ?? '不限上限'} 词区间。`,
      });
    }
  }

  // 4. AI policy alignment
  if (opportunity.aiPolicy.status === 'disallowed' && work.aiDisclosure === 'assisted_drafting') {
    items.push({
      id: 'ai-policy-block',
      severity: 'block',
      category: 'disclosure',
      titleEn: 'AI-assisted drafting conflicts with publisher AI ban',
      titleZh: 'AI 辅助起草与该刊禁止 AI 政策冲突',
      detailEn: `${opportunity.publisher} prohibits AI-generated/assisted submissions.`,
      detailZh: `${opportunity.publisher} 明确禁止使用 AI 起草或生成的投稿作品。`,
    });
  } else if (opportunity.aiPolicy.status === 'unknown') {
    items.push({
      id: 'ai-policy-unknown',
      severity: 'warn',
      category: 'disclosure',
      titleEn: 'Publisher AI policy is unstated',
      titleZh: '出版商 AI 政策未明示',
      detailEn: 'Confirm whether any AI-assisted editing requires disclosure.',
      detailZh: '如使用过 AI 润色/翻译校对，请确认该刊是否要求披露。',
    });
  } else {
    items.push({
      id: 'ai-policy-ok',
      severity: 'pass',
      category: 'disclosure',
      titleEn: 'AI disclosure aligns with policy',
      titleZh: 'AI 披露声明与该刊政策兼容',
      detailEn: `Work AI disclosure: ${work.aiDisclosure}; publisher policy: ${opportunity.aiPolicy.status}.`,
      detailZh: `作品声明：${work.aiDisclosure}；刊物政策：${opportunity.aiPolicy.status}。`,
    });
  }

  // 5. Live tracker conflict check (simultaneous / duplicate / reprint / exclusivity)
  const safety = checkCandidateSubmissionSafety(
    trackerState,
    work.id,
    opportunity,
    opportunitiesById,
    asOfIso,
  );
  if (safety.conflicts.length === 0) {
    items.push({
      id: 'conflicts-clear',
      severity: 'pass',
      category: 'conflicts',
      titleEn: 'No live simultaneous or rights conflicts',
      titleZh: '未发现一稿多投或版权独占期冲突',
      detailEn:
        'Cross-checked against all active and accepted records in your local submission log.',
      detailZh: '已与你本地投稿日志中全部在审及已录用记录交叉核对，无冲突。',
    });
  } else {
    for (const conflict of safety.conflicts) {
      items.push({
        id: `conflict-${conflict.id}`,
        severity: conflict.severity === 'blocking' ? 'block' : 'warn',
        category: 'conflicts',
        titleEn: conflict.messageEn,
        titleZh: conflict.messageZh,
        detailEn: conflict.actionEn,
        detailZh: conflict.actionZh,
      });
    }
  }

  // 6. Rights posture check (advisory — contracts are signed after acceptance, not at submission)
  const rights = analyzeOpportunityRights(opportunity);
  items.push({
    id: 'rights-posture',
    severity: rights.overallRisk === 'author_friendly' ? 'pass' : 'warn',
    category: 'rights',
    titleEn: `Rights risk posture: ${rights.overallRisk}`,
    titleZh: `版权风险评估：${rights.overallRisk}`,
    detailEn: rights.writerSummaryEn,
    detailZh: rights.writerSummaryZh,
  });

  // 7. Blind reading / anonymization check
  const mentionsBlind =
    /\b(?:blind\s+reading|anonymous|remove\s+your\s+name|no\s+identifying\s+information)\b/i.test(
      opportunity.submissionRequirementsSummary,
    );
  items.push({
    id: 'format-shunn-and-blind',
    severity: mentionsBlind ? 'warn' : 'pass',
    category: 'formatting',
    titleEn: mentionsBlind
      ? 'Blind reading required — strip author name from manuscript file'
      : 'Standard Manuscript Format (Shunn) reminder',
    titleZh: mentionsBlind
      ? '该刊实行匿名审稿——务必清除稿件正文与文档属性中的作者姓名'
      : '英文标准稿件格式（Shunn 格式）自查提示',
    detailEn: mentionsBlind
      ? 'Remove your name, email, and headers from the uploaded manuscript document and file metadata.'
      : 'Use 12pt Times New Roman or serif font, double-spaced, 1-inch margins, rounded word count on page 1.',
    detailZh: mentionsBlind
      ? '请删除稿件正文页眉、封面及文档属性中的姓名与邮箱，仅在投稿系统表单中填写个人联系信息。'
      : '建议使用 12 号 Times New Roman 字体、双倍行距、1 英寸页边距，首页右上角标注约略词数。',
  });

  const blockingCount = items.filter((i) => i.severity === 'block').length;
  const warningCount = items.filter((i) => i.severity === 'warn').length;
  const passingCount = items.filter((i) => i.severity === 'pass').length;

  return {
    opportunityId: opportunity.id,
    publisher: opportunity.publisher,
    workTitle: work.title,
    readyToSubmit: blockingCount === 0,
    blockingCount,
    warningCount,
    passingCount,
    items,
  };
}
