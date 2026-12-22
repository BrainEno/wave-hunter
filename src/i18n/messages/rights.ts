/**
 * Bilingual dictionaries for the Literary Rights & Contract Clause Risk Analyzer.
 */

export const RIGHTS_EN = {
  'rights.title': 'Literary Rights & Contract Clause Risk Analyzer',
  'rights.subtitle':
    'Evidence-grounded rights posture across all catalog markets plus a 100% offline contract clause scanner. Unknown or unstated rights are never assumed author-friendly — this tool highlights exact questions to ask editors before signing (informational aid, not legal advice).',
  'rights.matrixHeading': 'Catalog Rights Comparison Matrix',
  'rights.filterRiskLabel': 'Filter by risk tier',
  'rights.filterAll': 'All tiers',
  'rights.tier.author_friendly': 'Author-friendly',
  'rights.tier.review_carefully': 'Review carefully',
  'rights.tier.high_caution': 'High caution',
  'rights.tier.unknown': 'Unknown / unstated',
  'rights.colPublisher': 'Publisher',
  'rights.colTier': 'Risk Posture',
  'rights.colScope': 'Detected Scope',
  'rights.colReversion': 'Reversion',
  'rights.colAiTraining': 'AI Training Protection',
  'rights.colQuestions': 'Questions for Editor',
  'rights.detailHeading': 'Detailed 12-Dimension Rights Breakdown',
  'rights.selectOpp': 'Inspect publisher rights',
  'rights.scannerHeading': 'Offline Contract / Rights Clause Scanner',
  'rights.scannerHint':
    'Paste a rights paragraph from a publisher FAQ or publishing agreement (never paste manuscript text). Scanned 100% locally via deterministic literary publishing patterns — zero network calls.',
  'rights.scannerPlaceholder':
    'e.g. "Author grants First North American Serial Rights and non-exclusive archival rights. All rights revert to the Author upon publication."',
  'rights.scannerRun': 'Scan Clause Locally',
  'rights.scannerClear': 'Clear',
  'rights.scannerEmpty':
    'Paste a rights clause above to inspect detected red flags, yellow flags, and green flags.',
  'rights.redFlags': 'Red Flags (High Caution)',
  'rights.yellowFlags': 'Yellow Flags (Clarify Before Signing)',
  'rights.greenFlags': 'Green Flags (Author-Protective)',
  'rights.noFlagsInGroup': 'None detected in this excerpt.',
} as const;

export const RIGHTS_ZH: Readonly<Record<keyof typeof RIGHTS_EN, string>> = {
  'rights.title': '文学版权条款与合同风险分析器',
  'rights.subtitle':
    '基于官方证据评估全目录刊物的版权友好度，并内置 100% 离线运行的合同/版权条款扫描器。未明示条款绝不默认对作者有利——帮你精准定位签约前必须向编辑核实的条款（仅供信息参考，不构成正式法律意见）。',
  'rights.matrixHeading': '全目录版权条款横向对比矩阵',
  'rights.filterRiskLabel': '按风险等级筛选',
  'rights.filterAll': '全部等级',
  'rights.tier.author_friendly': '作者友好',
  'rights.tier.review_carefully': '需仔细审阅',
  'rights.tier.high_caution': '高度警惕',
  'rights.tier.unknown': '未知 / 未明示',
  'rights.colPublisher': '出版方',
  'rights.colTier': '风险评估',
  'rights.colScope': '识别到的权利范围',
  'rights.colReversion': '版权回归',
  'rights.colAiTraining': 'AI 训练限制',
  'rights.colQuestions': '建议向编辑核实',
  'rights.detailHeading': '12 维度文学版权深度拆解',
  'rights.selectOpp': '选择要详查版权的出版方',
  'rights.scannerHeading': '离线版权/合同条款风险扫描器',
  'rights.scannerHint':
    '粘贴出版方官网的版权说明或录用合同条款（切勿粘贴稿件正文）。100% 本地正则与术语规则扫描，零网络请求。',
  'rights.scannerPlaceholder':
    '例如："Author grants First North American Serial Rights and non-exclusive archival rights. All rights revert to the Author upon publication."',
  'rights.scannerRun': '本地离线扫描条款',
  'rights.scannerClear': '清空',
  'rights.scannerEmpty':
    '请在上方粘贴英文版权条款，即可本地识别高危红旗、需澄清黄旗与作者友好绿旗。',
  'rights.redFlags': '高危警示（红旗条款）',
  'rights.yellowFlags': '需签约前核实（黄旗条款）',
  'rights.greenFlags': '作者友好保障（绿旗条款）',
  'rights.noFlagsInGroup': '该段摘录中未检出此类条款。',
};
