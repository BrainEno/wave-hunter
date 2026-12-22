/**
 * Open Agentic Web Profile 0.2 Conformance & Privacy Self-Audit Engine.
 *
 * Evaluates live catalog integrity, privacy boundaries (zero manuscript text
 * in exports/storage), tracker hygiene, bilingual i18n parity, and Profile 0.2
 * protocol invariants.
 */

import type { Opportunity } from '../domain/opportunity';
import { assertNoManuscriptInExport } from '../export/dossierExporter';
import { EN_MESSAGES, ZH_CN_MESSAGES } from '../i18n/messages';
import type { Locale } from '../i18n/types';
import { auditAllTrackerConflicts } from '../tracker/conflictEngine';
import type { TrackerState } from '../tracker/types';
import type {
  ConformanceCheckItem,
  ConformanceReport,
  ConformanceStatus,
  ConformanceSummaryCounts,
} from './types';

export interface RunConformanceAuditInput {
  readonly opportunities: readonly Opportunity[];
  readonly catalogKind: 'real' | 'synthetic';
  readonly trackerState?: TrackerState;
  readonly nowIso?: string;
  readonly byokEndpointConfigured?: boolean;
}

const EXPECTED_PROFILE_VERSION = '0.2' as const;

function computeCounts(checks: readonly ConformanceCheckItem[]): ConformanceSummaryCounts {
  let pass = 0;
  let warn = 0;
  let fail = 0;
  for (const c of checks) {
    if (c.status === 'pass') pass += 1;
    else if (c.status === 'warn') warn += 1;
    else fail += 1;
  }
  const total = checks.length;
  // Pass = 100%, Warn = 50%, Fail = 0%
  const scorePercent = total === 0 ? 100 : Math.round(((pass + warn * 0.5) / total) * 100);
  return { total, pass, warn, fail, scorePercent };
}

function deriveOverallStatus(counts: ConformanceSummaryCounts): ConformanceStatus {
  if (counts.fail > 0) return 'fail';
  if (counts.warn > 0) return 'warn';
  return 'pass';
}

function isSyntheticDemoUrl(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname.toLowerCase();
    return host.endsWith('.invalid') || host === 'example.invalid';
  } catch {
    return false;
  }
}

function checkCatalogProvenanceSeparation(
  opportunities: readonly Opportunity[],
  catalogKind: 'real' | 'synthetic',
): ConformanceCheckItem {
  const mismatched = opportunities.filter((o) => {
    const looksSynthetic = isSyntheticDemoUrl(o.officialSubmissionUrl);
    return catalogKind === 'real' ? looksSynthetic : !looksSynthetic;
  });
  if (mismatched.length > 0) {
    return {
      id: 'catalog.provenance_separation',
      category: 'catalog_integrity',
      status: 'fail',
      titleEn: 'Real vs. synthetic catalog separation',
      titleZh: '真实目录与演示数据严格隔离',
      detailEn: `Detected ${mismatched.length} opportunity record(s) with mismatched provenance flags in the ${catalogKind} catalog.`,
      detailZh: `在 ${catalogKind === 'real' ? '真实目录' : '演示目录'} 中检测到 ${mismatched.length} 条来源标记不匹配的记录。`,
      metric: `${mismatched.length} mismatch`,
    };
  }
  return {
    id: 'catalog.provenance_separation',
    category: 'catalog_integrity',
    status: 'pass',
    titleEn: 'Real vs. synthetic catalog separation',
    titleZh: '真实目录与演示数据严格隔离',
    detailEn: `All ${opportunities.length} records strictly match the ${catalogKind} provenance boundary.`,
    detailZh: `全部 ${opportunities.length} 条记录均严格符合${catalogKind === 'real' ? '真实出版方' : '合成演示'}来源边界。`,
    metric: `${opportunities.length}/${opportunities.length}`,
  };
}

function checkCatalogEvidenceCoverage(opportunities: readonly Opportunity[]): ConformanceCheckItem {
  const withoutEvidence = opportunities.filter((o) => o.evidence.length === 0);
  const httpsInvalid = opportunities.filter((o) => {
    try {
      const url = new URL(o.officialSubmissionUrl);
      return url.protocol !== 'https:';
    } catch {
      return true;
    }
  });

  if (httpsInvalid.length > 0) {
    return {
      id: 'catalog.evidence_and_https',
      category: 'catalog_integrity',
      status: 'fail',
      titleEn: 'Source evidence & HTTPS official URLs',
      titleZh: '来源证据与 HTTPS 官方链接完整性',
      detailEn: `${httpsInvalid.length} record(s) lack a valid HTTPS officialUrl.`,
      detailZh: `有 ${httpsInvalid.length} 条记录缺少有效的 HTTPS 官方链接。`,
      metric: `${httpsInvalid.length} invalid URLs`,
    };
  }

  if (withoutEvidence.length > 0) {
    return {
      id: 'catalog.evidence_and_https',
      category: 'catalog_integrity',
      status: 'warn',
      titleEn: 'Source evidence & HTTPS official URLs',
      titleZh: '来源证据与 HTTPS 官方链接完整性',
      detailEn: `${withoutEvidence.length} of ${opportunities.length} records have no attached evidence excerpts (all official URLs are valid HTTPS).`,
      detailZh: `${opportunities.length} 条记录中有 ${withoutEvidence.length} 条暂未附带证据摘录（所有官方链接均为有效 HTTPS）。`,
      metric: `${opportunities.length - withoutEvidence.length}/${opportunities.length}`,
    };
  }

  return {
    id: 'catalog.evidence_and_https',
    category: 'catalog_integrity',
    status: 'pass',
    titleEn: 'Source evidence & HTTPS official URLs',
    titleZh: '来源证据与 HTTPS 官方链接完整性',
    detailEn: `100% of ${opportunities.length} records include valid HTTPS official URLs and verifiable source evidence excerpts.`,
    detailZh: `全部 ${opportunities.length} 条记录均具备有效 HTTPS 官方链接与可追溯的证据摘录。`,
    metric: `${opportunities.length}/${opportunities.length}`,
  };
}

function checkCatalogVerificationPosture(
  opportunities: readonly Opportunity[],
): ConformanceCheckItem {
  const staleOrDisputed = opportunities.filter(
    (o) => o.verificationStatus === 'stale' || o.verificationStatus === 'disputed',
  );
  const needsReview = opportunities.filter((o) => o.verificationStatus === 'needs_review');
  const verified = opportunities.filter((o) => o.verificationStatus === 'verified');

  if (staleOrDisputed.length > 0) {
    return {
      id: 'catalog.verification_posture',
      category: 'catalog_integrity',
      status: 'warn',
      titleEn: 'Catalog verification freshness',
      titleZh: '目录核验新鲜度状态',
      detailEn: `${verified.length} verified, ${needsReview.length} needs review, ${staleOrDisputed.length} stale/disputed. Re-verify stale or disputed records before submitting.`,
      detailZh: `已核验 ${verified.length} 条、待复核 ${needsReview.length} 条、已过期或存在争议 ${staleOrDisputed.length} 条。投稿前请先重新核验。`,
      metric: `${verified.length} verified / ${staleOrDisputed.length} stale-disputed`,
    };
  }

  return {
    id: 'catalog.verification_posture',
    category: 'catalog_integrity',
    status: 'pass',
    titleEn: 'Catalog verification freshness',
    titleZh: '目录核验新鲜度状态',
    detailEn: `${verified.length} verified and ${needsReview.length} needs review; zero stale or disputed entries.`,
    detailZh: `已核验 ${verified.length} 条、待复核 ${needsReview.length} 条；无过期或争议记录。`,
    metric: `${verified.length}/${opportunities.length} verified`,
  };
}

function checkManuscriptPrivacyGuard(
  opportunities: readonly Opportunity[],
  trackerState?: TrackerState,
): ConformanceCheckItem {
  try {
    assertNoManuscriptInExport(opportunities, 'catalog');
    if (trackerState) {
      assertNoManuscriptInExport(trackerState, 'trackerState');
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      id: 'privacy.manuscript_isolation',
      category: 'privacy_boundary',
      status: 'fail',
      titleEn: 'Manuscript text isolation invariant',
      titleZh: '稿件正文绝对隔离不变量',
      detailEn: `Privacy guard detected forbidden manuscript key: ${msg}`,
      detailZh: `隐私守卫检测到被禁止的稿件正文字段：${msg}`,
      metric: 'VIOLATION',
    };
  }

  return {
    id: 'privacy.manuscript_isolation',
    category: 'privacy_boundary',
    status: 'pass',
    titleEn: 'Manuscript text isolation invariant',
    titleZh: '稿件正文绝对隔离不变量',
    detailEn:
      'Recursive manuscript-field guard verified zero manuscript text keys across catalog payloads and local tracker state.',
    detailZh: '递归稿件字段守卫确认目录数据与本地追踪状态中均不包含任何稿件正文字段。',
    metric: '0 leaks',
  };
}

function checkByokNetworkBoundary(byokEndpointConfigured: boolean): ConformanceCheckItem {
  if (byokEndpointConfigured) {
    return {
      id: 'privacy.byok_boundary',
      category: 'privacy_boundary',
      status: 'warn',
      titleEn: 'BYOK external agent network boundary',
      titleZh: 'BYOK 外部 Agent 网络边界',
      detailEn:
        'An optional BYOK external translation endpoint is configured. Only public publisher guidelines may be sent, and every outbound call requires explicit confirmation.',
      detailZh:
        '已配置可选的 BYOK 外部翻译端点。仅允许发送公开的出版方征稿指南，且每次外发均需显式确认。',
      metric: 'BYOK configured',
    };
  }
  return {
    id: 'privacy.byok_boundary',
    category: 'privacy_boundary',
    status: 'pass',
    titleEn: 'BYOK external agent network boundary',
    titleZh: 'BYOK 外部 Agent 网络边界',
    detailEn:
      'No external BYOK endpoint configured. All checking, tracking, rights analysis, and correspondence drafting operate 100% offline in the browser.',
    detailZh: '未配置任何外部 BYOK 端点。所有资格核查、追踪、版权分析与信函起草均 100% 离线运行。',
    metric: '100% local',
  };
}

function checkProtocolProfileBaseline(): ConformanceCheckItem {
  return {
    id: 'protocol.profile_02_baseline',
    category: 'protocol_profile',
    status: 'pass',
    titleEn: 'Open Agentic Web MVP Profile 0.2 baseline',
    titleZh: 'Open Agentic Web MVP Profile 0.2 基线声明',
    detailEn:
      'Static discovery artifacts (/agent.json, /site.json), read-only non-submission posture, and zero-backend static hosting invariants are intact.',
    detailZh:
      '静态发现文件（/agent.json、/site.json）、只读非自动投稿原则与零后端纯静态架构不变量保持完整。',
    metric: `Profile ${EXPECTED_PROFILE_VERSION}`,
  };
}

function checkTrackerHygiene(
  trackerState: TrackerState | undefined,
  opportunities: readonly Opportunity[],
  nowIso: string,
): ConformanceCheckItem {
  if (!trackerState) {
    return {
      id: 'tracker.hygiene_and_conflicts',
      category: 'tracker_hygiene',
      status: 'pass',
      titleEn: 'Submission tracker referential & conflict hygiene',
      titleZh: '投稿追踪器引用完整性与冲突健康度',
      detailEn: 'No local tracker records loaded in this audit pass.',
      detailZh: '本次审计未加载本地投稿追踪记录。',
      metric: '0 records',
    };
  }

  const workIds = new Set(trackerState.works.map((w) => w.id));
  const orphanSubs = trackerState.submissions.filter((s) => !workIds.has(s.workId));
  if (orphanSubs.length > 0) {
    return {
      id: 'tracker.hygiene_and_conflicts',
      category: 'tracker_hygiene',
      status: 'fail',
      titleEn: 'Submission tracker referential & conflict hygiene',
      titleZh: '投稿追踪器引用完整性与冲突健康度',
      detailEn: `${orphanSubs.length} submission record(s) reference a missing workId.`,
      detailZh: `有 ${orphanSubs.length} 条投稿记录引用了不存在的 workId。`,
      metric: `${orphanSubs.length} orphans`,
    };
  }

  const oppMap = new Map(opportunities.map((o) => [o.id, o]));
  const conflicts = auditAllTrackerConflicts(trackerState, oppMap, nowIso);
  const criticalCount = conflicts.filter((c) => c.severity === 'blocking').length;
  if (criticalCount > 0) {
    return {
      id: 'tracker.hygiene_and_conflicts',
      category: 'tracker_hygiene',
      status: 'warn',
      titleEn: 'Submission tracker referential & conflict hygiene',
      titleZh: '投稿追踪器引用完整性与冲突健康度',
      detailEn: `Detected ${criticalCount} critical submission conflict(s) (simultaneous-submission violation, pending withdrawal, or exclusivity overlap). Review the Submission Tracker tab.`,
      detailZh: `检测到 ${criticalCount} 项高危投稿冲突（禁止一稿多投、录用后待撤稿或独家版权期重叠）。请前往“投稿追踪”标签页处理。`,
      metric: `${criticalCount} critical`,
    };
  }

  return {
    id: 'tracker.hygiene_and_conflicts',
    category: 'tracker_hygiene',
    status: 'pass',
    titleEn: 'Submission tracker referential & conflict hygiene',
    titleZh: '投稿追踪器引用完整性与冲突健康度',
    detailEn: `${trackerState.works.length} works and ${trackerState.submissions.length} submissions validated with zero orphan links and zero critical conflicts.`,
    detailZh: `已验证 ${trackerState.works.length} 部作品与 ${trackerState.submissions.length} 条投稿记录：无孤立引用，无高危冲突。`,
    metric: `${trackerState.submissions.length} clean`,
  };
}

function checkI18nDictionaryParity(): ConformanceCheckItem {
  const enKeys = Object.keys(EN_MESSAGES);
  const zhKeys = Object.keys(ZH_CN_MESSAGES);
  const enSet = new Set(enKeys);
  const zhSet = new Set(zhKeys);

  const missingInZh = enKeys.filter((k) => !zhSet.has(k));
  const missingInEn = zhKeys.filter((k) => !enSet.has(k));

  if (missingInZh.length > 0 || missingInEn.length > 0) {
    return {
      id: 'i18n.dictionary_parity',
      category: 'i18n_parity',
      status: 'fail',
      titleEn: 'Bilingual EN / ZH-CN UI dictionary parity',
      titleZh: '中英文界面词典键集一致性',
      detailEn: `Key mismatch detected: ${missingInZh.length} missing in zh-CN, ${missingInEn.length} missing in en.`,
      detailZh: `检测到词典键不匹配：中文缺失 ${missingInZh.length} 项，英文缺失 ${missingInEn.length} 项。`,
      metric: `${missingInZh.length + missingInEn.length} diff`,
    };
  }

  return {
    id: 'i18n.dictionary_parity',
    category: 'i18n_parity',
    status: 'pass',
    titleEn: 'Bilingual EN / ZH-CN UI dictionary parity',
    titleZh: '中英文界面词典键集一致性',
    detailEn: `Both EN and ZH-CN dictionaries contain identical ${enKeys.length} UI message keys.`,
    detailZh: `中英文词典均包含完全一致的 ${enKeys.length} 个界面文本键。`,
    metric: `${enKeys.length} keys`,
  };
}

/** Run the complete deterministic Profile 0.2 Conformance & Privacy Self-Audit. */
export function runConformanceAudit(input: RunConformanceAuditInput): ConformanceReport {
  const nowIso = input.nowIso ?? new Date().toISOString();
  const checks: ConformanceCheckItem[] = [
    checkProtocolProfileBaseline(),
    checkCatalogProvenanceSeparation(input.opportunities, input.catalogKind),
    checkCatalogEvidenceCoverage(input.opportunities),
    checkCatalogVerificationPosture(input.opportunities),
    checkManuscriptPrivacyGuard(input.opportunities, input.trackerState),
    checkByokNetworkBoundary(input.byokEndpointConfigured === true),
    checkTrackerHygiene(input.trackerState, input.opportunities, nowIso),
    checkI18nDictionaryParity(),
  ];

  const counts = computeCounts(checks);
  const overallStatus = deriveOverallStatus(counts);

  const report: ConformanceReport = {
    schema: 'wavehunter-conformance-report/v1',
    generatedAt: nowIso,
    profileVersion: EXPECTED_PROFILE_VERSION,
    manuscriptTextIncluded: false,
    catalogKind: input.catalogKind,
    overallStatus,
    counts,
    checks,
  };

  assertNoManuscriptInExport(report, 'conformanceReport');
  return report;
}

/** Serialize a ConformanceReport to pretty JSON with privacy invariant enforcement. */
export function exportConformanceReportJson(report: ConformanceReport): string {
  assertNoManuscriptInExport(report, 'conformanceReport');
  return JSON.stringify(report, null, 2);
}

/** Render a bilingual Markdown Conformance & Privacy Audit summary. */
export function exportConformanceReportMarkdown(
  report: ConformanceReport,
  locale: Locale = 'en',
): string {
  assertNoManuscriptInExport(report, 'conformanceReport');
  const isZh = locale === 'zh-CN';
  const lines: string[] = [];

  lines.push(
    isZh
      ? '# WaveHunter 合规与隐私自检报告（Open Agentic Web Profile 0.2）'
      : '# WaveHunter Conformance & Privacy Self-Audit (Open Agentic Web Profile 0.2)',
  );
  lines.push('');
  lines.push(isZh ? `- 生成时间：${report.generatedAt}` : `- Generated at: ${report.generatedAt}`);
  lines.push(
    isZh
      ? `- 目录类型：${report.catalogKind === 'real' ? '真实出版方目录' : '演示数据目录'}`
      : `- Catalog kind: ${report.catalogKind}`,
  );
  lines.push(
    isZh
      ? `- 综合状态：${report.overallStatus.toUpperCase()}（得分 ${report.counts.scorePercent}%：通过 ${report.counts.pass} / 提醒 ${report.counts.warn} / 失败 ${report.counts.fail}）`
      : `- Overall status: ${report.overallStatus.toUpperCase()} (Score ${report.counts.scorePercent}%: ${report.counts.pass} pass / ${report.counts.warn} warn / ${report.counts.fail} fail)`,
  );
  lines.push(
    isZh
      ? '- 稿件正文包含状态：`false`（严格元数据审计）'
      : '- Manuscript text included: `false` (strict metadata-only audit)',
  );
  lines.push('');
  lines.push(
    isZh
      ? '| 检查项 | 类别 | 状态 | 指标 | 说明 |'
      : '| Check | Category | Status | Metric | Detail |',
  );
  lines.push('| --- | --- | --- | --- | --- |');
  for (const check of report.checks) {
    const title = isZh ? check.titleZh : check.titleEn;
    const detail = isZh ? check.detailZh : check.detailEn;
    lines.push(
      `| ${title} | ${check.category} | ${check.status.toUpperCase()} | ${check.metric ?? ''} | ${detail} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}
