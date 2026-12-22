/**
 * Bilingual dictionaries for the Open Agentic Web Profile 0.2 Conformance &
 * Privacy Self-Audit Panel.
 */

export const CONFORMANCE_EN = {
  'conformance.title': 'Open Agentic Web Profile 0.2 Conformance & Privacy Self-Audit',
  'conformance.subtitle':
    'Live deterministic verification of WaveHunter’s protocol baseline, real-vs-synthetic catalog isolation, HTTPS evidence integrity, manuscript-text privacy guard, local tracker hygiene, and bilingual i18n parity.',
  'conformance.overallScore': 'Conformance Score',
  'conformance.statusPass': 'PASS',
  'conformance.statusWarn': 'WARN',
  'conformance.statusFail': 'FAIL',
  'conformance.rerun': 'Re-run Self-Audit',
  'conformance.exportJson': 'Download Audit JSON',
  'conformance.exportMd': 'Download Audit Markdown',
  'conformance.colCheck': 'Check',
  'conformance.colCategory': 'Category',
  'conformance.colStatus': 'Status',
  'conformance.colMetric': 'Metric',
  'conformance.colDetail': 'Detail',
  'conformance.privacyBadge': 'Manuscript text included: false',
} as const;

export const CONFORMANCE_ZH: Readonly<Record<keyof typeof CONFORMANCE_EN, string>> = {
  'conformance.title': 'Open Agentic Web Profile 0.2 合规与隐私自检面板',
  'conformance.subtitle':
    '实时确定性核查 WaveHunter 的协议基线、真实与演示目录隔离、HTTPS 官方证据完整性、稿件正文绝对隔离守卫、本地追踪器引用健康度以及中英文词典键集一致性。',
  'conformance.overallScore': '综合合规得分',
  'conformance.statusPass': '通过',
  'conformance.statusWarn': '提醒',
  'conformance.statusFail': '失败',
  'conformance.rerun': '重新执行自检',
  'conformance.exportJson': '下载自检报告 JSON',
  'conformance.exportMd': '下载自检报告 Markdown',
  'conformance.colCheck': '检查项',
  'conformance.colCategory': '类别',
  'conformance.colStatus': '状态',
  'conformance.colMetric': '指标',
  'conformance.colDetail': '详细说明',
  'conformance.privacyBadge': '稿件正文包含状态：false（纯元数据）',
};
