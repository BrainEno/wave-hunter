/**
 * Bilingual dictionaries for the core workbench panels:
 * Word Counter, Eligibility Checker, Scheduler, Batch Screener,
 * Compare, Catalog Audit, and Publisher Nodes.
 */

export const WORKBENCH_EN = {
  // Word Counter
  'wordCounter.title': 'Local-Only Manuscript Word Counter',
  'wordCounter.privacyBanner':
    'Privacy Guarantee: Text pasted here is counted strictly inside your browser memory. It is never transmitted over the network, never logged, and never saved to localStorage.',
  'wordCounter.placeholder':
    'Paste your manuscript excerpt or full draft here to count words locally…',
  'wordCounter.applyToEligibility': 'Use count in Eligibility',
  'wordCounter.clearText': 'Clear text',
  'wordCounter.words': 'Words',
  'wordCounter.lines': 'Lines',
  'wordCounter.characters': 'Characters',
  'wordCounter.paragraphs': 'Paragraphs',
  'wordCounter.readingMinutes': 'Est. reading min',

  // Eligibility Panel
  'eligibility.title': 'Eligibility Checker',
  'eligibility.subtitle':
    'Check a manuscript’s metadata against the selected opportunity’s official rules. Unknown or unstated rules are never assumed permissive.',
  'eligibility.selectOpportunity': 'Opportunity to check',
  'eligibility.workTitle': 'Manuscript title (metadata only)',
  'eligibility.genre': 'Genre',
  'eligibility.wordCount': 'Word count',
  'eligibility.language': 'Language',
  'eligibility.previouslyPublished': 'Previously published?',
  'eligibility.simultaneousIntent': 'Planning simultaneous submissions?',
  'eligibility.aiDisclosure': 'AI usage disclosure',
  'eligibility.runCheck': 'Run Eligibility Check',
  'eligibility.verdictEligible': 'Eligible',
  'eligibility.verdictNeedsVerification': 'Needs Verification',
  'eligibility.verdictNotEligible': 'Not Eligible',

  // Scheduler Panel
  'scheduler.title': 'Submission Wave Scheduler',
  'scheduler.subtitle':
    'Plan non-conflicting submission waves ordered by verified deadlines, simultaneous-submission policy, and cooldown rules.',
  'scheduler.strategyLabel': 'Scheduling strategy',
  'scheduler.exportPlan': 'Export Schedule',

  // Batch Screener Panel
  'batch.title': 'Batch Eligibility Screener',
  'batch.subtitle':
    'Screen one manuscript profile against the entire catalog at once to identify eligible markets, blocking rules, and policies requiring manual verification.',
  'batch.eligibleCount': 'Eligible',
  'batch.verifyCount': 'Needs Verification',
  'batch.ineligibleCount': 'Not Eligible',
  'batch.exportDossier': 'Export Screening Dossier',

  // Compare Panel
  'compare.title': 'Side-by-Side Opportunity Comparison',
  'compare.subtitle':
    'Compare up to 4 literary markets across deadlines, reading fees, word counts, simultaneous policies, AI rules, and rights.',
  'compare.emptyHint': 'Select at least 2 opportunities below to compare them side-by-side.',

  // Catalog Audit Panel
  'audit.title': 'Catalog Evidence Freshness & Integrity Auditor',
  'audit.subtitle':
    'Inspect verification freshness, evidence field coverage, expiring deadlines, and run the conservative human reverification workflow.',
  'audit.exportReport': 'Export Audit Report',

  // Publisher Node Panel
  'nodes.title': 'Publisher Agent Nodes (Peer Composition)',
  'nodes.subtitle':
    'Inspect static Open Agentic Web Profile 0.2 peer publisher nodes and verify their machine-readable guidelines feeds.',
} as const;

export const WORKBENCH_ZH: Readonly<Record<keyof typeof WORKBENCH_EN, string>> = {
  // Word Counter
  'wordCounter.title': '本地离线稿件字数统计器',
  'wordCounter.privacyBanner':
    '隐私承诺：粘贴于此的稿件正文仅在浏览器内存中实时计算字数，绝不发起任何网络请求、绝不写入日志，也绝不保存到 localStorage。',
  'wordCounter.placeholder': '在此粘贴你的稿件片段或完整草稿，纯本地统计词数与行数…',
  'wordCounter.applyToEligibility': '将词数填入资格核查',
  'wordCounter.clearText': '清空文本',
  'wordCounter.words': '词数 (Words)',
  'wordCounter.lines': '行数 (Lines)',
  'wordCounter.characters': '字符数',
  'wordCounter.paragraphs': '段落数',
  'wordCounter.readingMinutes': '预计阅读(分)',

  // Eligibility Panel
  'eligibility.title': '单刊投稿资格核查器',
  'eligibility.subtitle':
    '将你的作品元数据与所选刊物的官方规则逐项比对。未明示或存疑的条款绝不默认放行，而是保守标出需人工核实。',
  'eligibility.selectOpportunity': '选择要核查的投稿机会',
  'eligibility.workTitle': '作品标题（仅元数据）',
  'eligibility.genre': '作品体裁',
  'eligibility.wordCount': '作品词数',
  'eligibility.language': '作品语言',
  'eligibility.previouslyPublished': '是否曾公开发表？',
  'eligibility.simultaneousIntent': '是否计划一稿多投？',
  'eligibility.aiDisclosure': 'AI 使用情况声明',
  'eligibility.runCheck': '执行资格核查',
  'eligibility.verdictEligible': '符合投稿资格',
  'eligibility.verdictNeedsVerification': '需人工核实条款',
  'eligibility.verdictNotEligible': '不符合投稿条件',

  // Scheduler Panel
  'scheduler.title': '投稿波次排期器',
  'scheduler.subtitle':
    '综合官方截止日期、一稿多投政策与冷却期限制，自动规划互不冲突的分批投稿波次。',
  'scheduler.strategyLabel': '排期策略',
  'scheduler.exportPlan': '导出排期方案',

  // Batch Screener Panel
  'batch.title': '全目录批量资格初筛',
  'batch.subtitle':
    '将一部作品的元数据一次性对照当前全部目录刊物，快速分流可投刊物、待核实刊物与存在硬性阻断的刊物。',
  'batch.eligibleCount': '符合资格',
  'batch.verifyCount': '待人工核实',
  'batch.ineligibleCount': '不符合条件',
  'batch.exportDossier': '导出初筛报告',

  // Compare Panel
  'compare.title': '多刊规则横向对比',
  'compare.subtitle':
    '同时对比最多 4 家文学刊物的截止日期、审稿费、字数限制、一稿多投规则、AI 政策与版权条款。',
  'compare.emptyHint': '请在下方至少勾选 2 条投稿机会以展开横向对比表。',

  // Catalog Audit Panel
  'audit.title': '目录证据新鲜度与完整性审计台',
  'audit.subtitle':
    '核查官方证据的时效性、字段覆盖度与临期截止日，并通过保守的人工重新核验工作流生成确定性更新提案。',
  'audit.exportReport': '导出审计报告',

  // Publisher Node Panel
  'nodes.title': '出版商 Agent 节点（对等协议互操作）',
  'nodes.subtitle':
    '检查符合 Open Agentic Web Profile 0.2 规范的静态出版商对等节点，验证其机器可读的征稿规则 Feed。',
};
