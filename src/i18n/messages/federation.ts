/**
 * English and Simplified Chinese UI messages for Live Federated OAW Publisher
 * Node Discovery and Deterministic Local Custom Opportunity Intake.
 */

export const FEDERATION_EN = {
  'liveHub.kicker': 'DECENTRALIZED DISCOVERY · BEYOND STATIC CATALOGS',
  'liveHub.title': 'Live OAW Nodes & Custom Opportunity Intake',
  'liveHub.subtitle':
    'Query live HTTPS Open Agentic Web publisher nodes with SHA-256 verification, or extract rules locally from any real magazine’s official guidelines.',
  'liveHub.openBtn': 'Live query / Add magazine',
  'liveHub.closeBtn': 'Hide live hub',
  'liveHub.tabNodes': 'Live OAW Nodes',
  'liveHub.tabCustom': 'Add Any Magazine (Local)',
  'liveHub.sourceLiveNodes': 'Live OAW Nodes',
  'liveHub.nodesIntro':
    'Fetch live agent-manifest.json and guidelines.json directly from decentralized HTTPS publisher origins. Every payload is origin-pinned, schema-validated, and SHA-256 attested fail-closed.',
  'liveHub.customNodePlaceholder': 'https://publisher-node.example',
  'liveHub.addNodeBtn': 'Add node URL',
  'liveHub.consentLabel':
    'I consent to send read-only CORS GET requests to the selected publisher origins for agent-manifest.json and guidelines.json (no manuscript, key, or private context is transmitted).',
  'liveHub.queryBtn': 'Query selected nodes live',
  'liveHub.queryingBtn': 'Querying live origins…',
  'liveHub.clearLiveBtn': 'Clear live results',
  'liveHub.nodeStatusOk': 'VERIFIED',
  'liveHub.nodeStatusFail': 'FAILED',
  'liveHub.inspectNodeBtn': 'Inspect in Discovery',
  'liveHub.customIntro':
    'Evaluate any literary magazine beyond the 25 curated entries. Paste official English guidelines below to extract word limits, fees, simultaneous policy, AI rules, and verbatim excerpts strictly in your browser (zero network requests).',
  'liveHub.publisherLabel': 'Publisher / Journal Name',
  'liveHub.publisherPlaceholder': 'e.g., AGNI Magazine',
  'liveHub.titleLabel': 'Call / Opportunity Title',
  'liveHub.titlePlaceholder': 'e.g., AGNI — Short Fiction',
  'liveHub.urlLabel': 'Official Guidelines HTTPS URL',
  'liveHub.urlPlaceholder': 'https://agnionline.bu.edu/submit',
  'liveHub.guidelinesLabel': 'Official Guidelines Text (no manuscript text)',
  'liveHub.guidelinesPlaceholder':
    'Paste official submission rules here (e.g., "We accept fiction up to 5,000 words. Reading fee is $3. Simultaneous submissions are welcome. No AI-generated work.")',
  'liveHub.extractBtn': 'Extract rules locally',
  'liveHub.saveBtn': 'Save to my catalog',
  'liveHub.extractedSummaryPrefix': 'Extracted',
  'liveHub.extractedSummarySuffix': 'structured rules with verbatim excerpts',
  'liveHub.savedCountPrefix': 'Saved custom magazines:',
  'liveHub.deleteBtn': 'Remove',
  'liveHub.exportJsonBtn': 'Export JSON',
  'liveHub.importJsonBtn': 'Import JSON',
  'liveHub.importPlaceholder': 'Paste WaveHunter custom catalog JSON bundle…',
  'liveHub.importApplyBtn': 'Validate & import',
  'liveHub.errorRequiredFields': 'Enter Publisher Name, Title, and a valid HTTPS Guidelines URL.',
  'liveHub.saveSuccess': 'Saved to your local Real Catalog and persisted in browser storage.',
  'liveHub.importSuccess': 'Imported validated opportunities into your local catalog.',
  'liveHub.liveBannerNote':
    'Live federated opportunities fetched over HTTPS from decentralized Open Agentic Web publisher nodes with SHA-256 provenance attestation.',
  'liveHub.emptyLive':
    'No live OAW nodes queried yet. Open "Live query / Add magazine" above, approve consent, and query live HTTPS publisher nodes.',
} as const;

export type FederationMessageKey = keyof typeof FEDERATION_EN;

export const FEDERATION_ZH: Readonly<Record<FederationMessageKey, string>> = {
  'liveHub.kicker': '去中心化实时发现 · 突破静态目录限制',
  'liveHub.title': '实时联邦节点查询与任意刊物录入',
  'liveHub.subtitle':
    '直接向开放智能体网络（OAW）HTTPS 刊物节点发起实时查询并做 SHA-256 存证，或在本地粘贴任意真实杂志的英文征稿启事自动提取规则。',
  'liveHub.openBtn': '实时查询 / 录入新刊物',
  'liveHub.closeBtn': '收起实时中心',
  'liveHub.tabNodes': '实时 OAW 联邦节点',
  'liveHub.tabCustom': '录入任意刊物（纯本地）',
  'liveHub.sourceLiveNodes': '实时联邦节点',
  'liveHub.nodesIntro':
    '直接从去中心化 HTTPS 刊物源站实时拉取 agent-manifest.json 与 guidelines.json。每个响应均执行源站锁定、严格 Schema 校验与 SHA-256 摘要存证（失败默认关闭）。',
  'liveHub.customNodePlaceholder': 'https://publisher-node.example',
  'liveHub.addNodeBtn': '添加节点地址',
  'liveHub.consentLabel':
    '我明确同意向所选刊物源站发起只读 CORS GET 请求以获取 agent-manifest.json 与 guidelines.json（绝不发送手稿、密钥或隐私上下文）。',
  'liveHub.queryBtn': '实时查询所选节点',
  'liveHub.queryingBtn': '正在实时查询源站…',
  'liveHub.clearLiveBtn': '清空实时结果',
  'liveHub.nodeStatusOk': '已核验',
  'liveHub.nodeStatusFail': '核验失败',
  'liveHub.inspectNodeBtn': '在目录中查看',
  'liveHub.customIntro':
    '突破内置 25 家刊物限制，随时评估全球任意英文文学杂志。在下方粘贴官方英文征稿启事，浏览器本地将确定性提取字数、费用、同时投稿、AI 政策与原文证据摘录（零网络请求）。',
  'liveHub.publisherLabel': '出版物 / 杂志名称',
  'liveHub.publisherPlaceholder': '例如：AGNI Magazine',
  'liveHub.titleLabel': '征稿标题',
  'liveHub.titlePlaceholder': '例如：AGNI — 短篇小说征稿',
  'liveHub.urlLabel': '官方征稿页面 HTTPS 地址',
  'liveHub.urlPlaceholder': 'https://agnionline.bu.edu/submit',
  'liveHub.guidelinesLabel': '官方征稿启事正文（请勿粘贴手稿）',
  'liveHub.guidelinesPlaceholder':
    '粘贴英文官方征稿规则（例如："We accept fiction up to 5,000 words. Reading fee is $3. Simultaneous submissions are welcome. No AI-generated work."）',
  'liveHub.extractBtn': '本地提取规则',
  'liveHub.saveBtn': '保存至我的目录',
  'liveHub.extractedSummaryPrefix': '已提取',
  'liveHub.extractedSummarySuffix': '项结构化规则并附带原文证据摘录',
  'liveHub.savedCountPrefix': '已保存自定义刊物：',
  'liveHub.deleteBtn': '删除',
  'liveHub.exportJsonBtn': '导出 JSON',
  'liveHub.importJsonBtn': '导入 JSON',
  'liveHub.importPlaceholder': '粘贴 WaveHunter 自定义目录 JSON 数据包…',
  'liveHub.importApplyBtn': '校验并导入',
  'liveHub.errorRequiredFields': '请填写杂志名称、征稿标题以及有效的 HTTPS 官方地址。',
  'liveHub.saveSuccess': '已保存至您的本地真实目录并持久化到浏览器存储。',
  'liveHub.importSuccess': '已通过校验并导入您的本地目录。',
  'liveHub.liveBannerNote':
    '以下为通过 HTTPS 从去中心化开放智能体网络（OAW）刊物节点实时拉取并经 SHA-256 存证的投稿机会。',
  'liveHub.emptyLive':
    '尚未查询任何实时 OAW 节点。请点击上方「实时查询 / 录入新刊物」，勾选授权后发起实时联邦查询。',
};
