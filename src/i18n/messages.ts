/**
 * Strongly-typed English and Simplified Chinese UI message dictionaries.
 *
 * Both locales MUST maintain identical key sets (enforced by unit tests).
 */

import type { Locale } from './types';

export const EN_MESSAGES = {
  // Header & shell
  'app.tagline':
    'Check the rules. Keep the work yours. Evidence-grounded literary submission checking with local-only Word Counter manuscript privacy.',
  'app.protocolPill': 'Open Agentic Web Profile 0.2',
  'app.loading': 'Loading catalog…',
  'app.catalogError': 'The catalog failed validation and could not be loaded.',
  'app.invalidUrlFilters': 'Invalid filter parameters in the URL:',

  // Language switcher
  'lang.label': 'Language',
  'lang.en': 'EN',
  'lang.zh': '中文',

  // Workspace tabs
  'tab.discovery': 'Discovery',
  'tab.batch': 'Batch Screener',
  'tab.compare': 'Compare',
  'tab.eligibility': 'Eligibility & Word Count',
  'tab.scheduler': 'Scheduler',
  'tab.audit': 'Catalog Audit',
  'tab.nodes': 'Publisher Nodes',
  'tab.translator': 'Agent Translator',

  // Catalog source toggle & banners
  'catalog.realPublishers': 'Real Publishers',
  'catalog.syntheticDemo': 'Synthetic Demo Fixtures',
  'catalog.realBannerTitle': 'Real Publisher Opportunities',
  'catalog.realBannerBreakdown': 'Verification status:',
  'catalog.verified': 'verified',
  'catalog.needsReview': 'needs review',
  'catalog.stale': 'stale',
  'catalog.disputed': 'disputed',
  'catalog.demoBannerTitle': 'Synthetic Demo Data',
  'catalog.realProvenanceNote':
    'Curated real literary submission opportunities verified directly against official publisher guidelines on 2026-12-22. Unstated, expired, stale, or conflicting policies are preserved explicitly; synthetic demo fixtures remain strictly separate.',
  'catalog.demoProvenanceNote':
    'Synthetic demonstration catalog for testing and protocol interoperability. Never treat these fixtures as real open submission calls.',
  'catalog.resultSingle': 'opportunity',
  'catalog.resultPlural': 'opportunities',
  'catalog.emptySearch': 'No opportunities match the current filters.',
  'catalog.selectPrompt': 'Select an opportunity to view its full detail.',

  // Badges
  'badge.realPublisher': 'Real publisher',
  'badge.syntheticFixture': 'Synthetic fixture',
  'badge.curatedTranslation': 'Curated ZH',
  'badge.agentTranslation': 'Agent ZH',
  'badge.originalEn': 'English original',
  'badge.staleTranslation': 'Saved Agent translation stale (fallback active)',

  // FilterBar
  'filter.ariaLabel': 'Opportunity filters',
  'filter.searchLabel': 'Search',
  'filter.searchPlaceholder': 'Search by title, publisher, or summary…',
  'filter.genreLabel': 'Genre',
  'filter.allGenres': 'All genres',
  'filter.statusLabel': 'Status',
  'filter.allStatuses': 'All statuses',
  'filter.typeLabel': 'Type',
  'filter.allTypes': 'All types',
  'filter.deadlineLabel': 'Deadline',
  'filter.allDeadlines': 'All deadlines',
  'filter.knownDeadline': 'Known deadline',
  'filter.unknownDeadline': 'Unknown deadline',
  'filter.reset': 'Reset filters',

  // Opportunity Card & Detail
  'field.deadline': 'Deadline',
  'field.fee': 'Fee',
  'field.submissionFee': 'Submission fee',
  'field.wordCount': 'Word count',
  'field.simultaneous': 'Simultaneous submissions',
  'field.aiPolicy': 'AI policy',
  'field.previouslyPublished': 'Previously published',
  'field.languages': 'Languages',
  'field.genres': 'Genres',
  'detail.checkEligibility': 'Check eligibility',
  'detail.translateWithAgent': 'Translate with Agent',
  'detail.close': 'Close',
  'detail.lastVerified': 'Last verified:',
  'detail.rightsSummary': 'Rights summary',
  'detail.aiPolicyNote': 'AI policy note',
  'detail.officialSource': 'Official source',
  'detail.sourceEvidence': 'Source evidence',
  'detail.noEvidence': 'Unknown — no source evidence recorded.',
  'detail.evidenceType': 'Type:',
  'detail.evidenceRetrieved': 'Retrieved:',
  'detail.evidenceMethod': 'Method:',
  'detail.evidenceFields': 'Fields supported:',
  'detail.showOriginalEn': 'Show original English',
  'detail.hideOriginalEn': 'Hide original English',
  'detail.originalEnLabel': 'Original English:',
  'detail.staleFallbackNotice':
    'Saved Agent translation is outdated (source guidelines changed). Showing the built-in curated translation or English original instead; your saved record is preserved until you re-import a fresh translation or clear it in Agent Translator.',

  // Agent Translator Panel
  'translator.title': 'Agent-Powered Literary Translation Hub',
  'translator.subtitle':
    'Built for non-English writers targeting English-language literary markets. Built-in curated Chinese glosses work offline immediately. WaveHunter never automatically reads manuscript text from the local Word Counter (which is processed strictly in your browser). The optional External Submission Page Assistant lets you paste text and, only after you inspect the preview and explicitly confirm, sends it to your own configured BYOK Agent endpoint. WaveHunter cannot automatically detect whether arbitrary pasted text contains personal manuscript prose; API keys remain in component memory only, are sent via the Authorization header, and are never written to URLs, localStorage, or logs.',
  'translator.modeCatalog': 'Catalog Opportunity Translation',
  'translator.modeExternal': 'External Submission Page Assistant',
  'translator.selectOpp': 'Select opportunity to translate',
  'translator.currentSource': 'Active translation source:',
  'translator.revertBuiltin': 'Revert to built-in curated translation',
  'translator.step1Title': 'Option A — One-Click BYOK Agent Translation (OpenAI-compatible)',
  'translator.routerUrl': 'Agent / LLM Router Endpoint (HTTPS or localhost)',
  'translator.modelName': 'Model name',
  'translator.apiKey': 'API Key (memory-only, never stored)',
  'translator.runByok': 'Translate via my Agent',
  'translator.running': 'Translating with Agent…',
  'translator.step2Title': 'Option B — Universal External Agent Bridge (Any User Agent)',
  'translator.step2Hint':
    'Copy the glossary-grounded prompt below to your own AI agent (Claude, ChatGPT, Gemini, local Ollama, etc.), then paste its returned `wavehunter-opportunity-translation/v1` JSON to validate and apply locally.',
  'translator.copyPrompt': 'Copy Agent Prompt',
  'translator.copied': 'Copied!',
  'translator.importLabel':
    'Paste Agent Translation JSON (`wavehunter-opportunity-translation/v1`)',
  'translator.importButton': 'Validate & Apply Agent Translation',
  'translator.importSuccess': 'Validated and saved Agent translation locally for this opportunity.',
  'translator.externalUrlLabel': 'External official submission URL (optional)',
  'translator.externalTextLabel':
    'Paste official English submission guidelines text (never manuscript text)',
  'translator.externalCopyPrompt': 'Copy External Page Translation Prompt',
  'translator.externalRunByok': 'Translate External Guidelines via my Agent',
  'translator.externalConfirmTitle': 'Pre-Send Privacy Confirmation Required',
  'translator.externalConfirmNotice':
    'Once confirmed, the pasted text below will be sent to your configured BYOK Agent endpoint. WaveHunter cannot automatically detect whether pasted text contains personal manuscript prose — please inspect the preview before sending.',
  'translator.externalPreviewLabel': 'Exact text preview to be sent:',
  'translator.externalConfirmCheckbox':
    'I confirm the pasted text above contains only public publisher submission guidelines (not personal manuscript text) and approve sending it to my configured BYOK Agent endpoint.',
  'translator.externalConfirmRequired':
    'Check the confirmation box above after inspecting the preview to enable sending to your BYOK Agent.',
  'translator.externalResultTitle': 'Agent Translation Output',
  'translator.savedCount': 'Saved User-Agent translations:',
  'translator.clearAll': 'Clear all Agent overrides',
  'translator.glossaryTitle': 'Literary Publishing Terminology Glossary (EN → 简体中文)',
  'translator.glossaryHint':
    'Automatically injected into every Agent translation prompt to prevent misleading literal machine translations of rights and submission rules.',
} as const;

export type MessageKey = keyof typeof EN_MESSAGES;

export const ZH_CN_MESSAGES: Readonly<Record<MessageKey, string>> = {
  // Header & shell
  'app.tagline':
    '核对投稿规则，守住作品主权。面向跨语种独立写作者的官方证据驱动投稿核查工具，本地字数统计器中的手稿文本仅在浏览器本地处理。',
  'app.protocolPill': 'Open Agentic Web Profile 0.2',
  'app.loading': '正在加载投稿机会目录…',
  'app.catalogError': '目录校验失败，无法加载。',
  'app.invalidUrlFilters': 'URL 中的筛选参数无效：',

  // Language switcher
  'lang.label': '界面语言',
  'lang.en': 'EN',
  'lang.zh': '中文',

  // Workspace tabs
  'tab.discovery': '发现机会',
  'tab.batch': '批量初筛',
  'tab.compare': '横向对比',
  'tab.eligibility': '资格核查与字数',
  'tab.scheduler': '投稿排期',
  'tab.audit': '目录审计',
  'tab.nodes': '出版商节点',
  'tab.translator': 'Agent 翻译助手',

  // Catalog source toggle & banners
  'catalog.realPublishers': '真实出版物',
  'catalog.syntheticDemo': '合成演示样例',
  'catalog.realBannerTitle': '家真实英文文学出版物机会',
  'catalog.realBannerBreakdown': '核验状态分布：',
  'catalog.verified': '已核验',
  'catalog.needsReview': '待人工复核',
  'catalog.stale': '证据已过期',
  'catalog.disputed': '存在官方冲突',
  'catalog.demoBannerTitle': '合成演示数据（仅用于测试）',
  'catalog.realProvenanceNote':
    '精选真实英文文学投稿机会，均于 2026-12-22 直接核对出版商官方投稿指南。未明示、已过期或存在冲突的条款均保守保留，与合成演示样例严格隔离。',
  'catalog.demoProvenanceNote':
    '用于测试与协议互操作演示的合成数据，请勿将其视为真实开放的投稿征集。',
  'catalog.resultSingle': '条投稿机会',
  'catalog.resultPlural': '条投稿机会',
  'catalog.emptySearch': '没有符合当前筛选条件的投稿机会。',
  'catalog.selectPrompt': '请从左侧选择一条投稿机会以查看完整规则与官方证据。',

  // Badges
  'badge.realPublisher': '真实出版物',
  'badge.syntheticFixture': '演示样例',
  'badge.curatedTranslation': '内置精校中文',
  'badge.agentTranslation': 'Agent 译文',
  'badge.originalEn': '英文原文',
  'badge.staleTranslation': 'Agent 译文已过期（已自动回退）',

  // FilterBar
  'filter.ariaLabel': '投稿机会筛选器',
  'filter.searchLabel': '搜索',
  'filter.searchPlaceholder': '按刊名、出版商或投稿摘要搜索（支持中英文）…',
  'filter.genreLabel': '体裁',
  'filter.allGenres': '全部体裁',
  'filter.statusLabel': '开放状态',
  'filter.allStatuses': '全部状态',
  'filter.typeLabel': '刊物类型',
  'filter.allTypes': '全部类型',
  'filter.deadlineLabel': '截止日期',
  'filter.allDeadlines': '全部截止情况',
  'filter.knownDeadline': '已知截止日期',
  'filter.unknownDeadline': '未注明截止日期',
  'filter.reset': '重置筛选',

  // Opportunity Card & Detail
  'field.deadline': '截止日期',
  'field.fee': '审稿费',
  'field.submissionFee': '审稿/投稿费',
  'field.wordCount': '字数要求',
  'field.simultaneous': '一稿多投',
  'field.aiPolicy': 'AI 政策',
  'field.previouslyPublished': '已发表/转载要求',
  'field.languages': '接受语言',
  'field.genres': '征稿体裁',
  'detail.checkEligibility': '核查投稿资格',
  'detail.translateWithAgent': '用我的 Agent 翻译',
  'detail.close': '关闭',
  'detail.lastVerified': '最近核验：',
  'detail.rightsSummary': '版权条款摘要',
  'detail.aiPolicyNote': 'AI 政策说明',
  'detail.officialSource': '官方投稿入口',
  'detail.sourceEvidence': '官方证据摘录',
  'detail.noEvidence': '未知 — 暂无已记录的官方证据。',
  'detail.evidenceType': '来源类型：',
  'detail.evidenceRetrieved': '抓取日期：',
  'detail.evidenceMethod': '核验方式：',
  'detail.evidenceFields': '支撑字段：',
  'detail.showOriginalEn': '展开英文原文对照',
  'detail.hideOriginalEn': '收起英文原文',
  'detail.originalEnLabel': '官方英文原文：',
  'detail.staleFallbackNotice':
    '已保存的 Agent 译文已过期（官方源指南已更新），当前已自动回退为内置精校中文或英文原文。旧记录仍保留在本地，你可以在 Agent 翻译助手中重新导入新译文或主动清除。',

  // Agent Translator Panel
  'translator.title': 'Agent 驱动的文学投稿翻译中心',
  'translator.subtitle':
    '专为面向英语国家投稿的非英语母语写作者打造。内置精校中文译文可离线秒开。WaveHunter 不会自动读取本地字数统计器（Word Counter）中的手稿内容，该处文本仅在浏览器本地处理。可选的外部投稿指南翻译助手允许你主动粘贴文本，仅在你检查预览并明确确认后，才会发送到你自行配置的 BYOK Agent 端点。WaveHunter 无法自动识别任意粘贴内容是否包含个人手稿；API Key 仅保留在组件内存中，通过 Authorization 请求头发送，不写入 URL、localStorage 或日志。',
  'translator.modeCatalog': '目录机会 Agent 翻译',
  'translator.modeExternal': '外部投稿页翻译助手',
  'translator.selectOpp': '选择要翻译的投稿机会',
  'translator.currentSource': '当前译文来源：',
  'translator.revertBuiltin': '恢复内置精校译文',
  'translator.step1Title': '方式 A — 一键调用我的 Agent（OpenAI 兼容接口 / BYOK）',
  'translator.routerUrl': 'Agent / LLM 路由地址（仅限 HTTPS 或 localhost）',
  'translator.modelName': '模型名称',
  'translator.apiKey': 'API Key（仅存内存，绝不写入本地存储）',
  'translator.runByok': '用我的 Agent 实时翻译',
  'translator.running': '正在调用 Agent 翻译…',
  'translator.step2Title': '方式 B — 通用外部 Agent 桥接（适配任意用户 Agent）',
  'translator.step2Hint':
    '复制下方内置文学出版术语表的 Prompt 发给你自己的 Agent（Claude / ChatGPT / Gemini / 本地 Ollama 等），将返回的 `wavehunter-opportunity-translation/v1` JSON 粘贴到下方校验并本地生效。',
  'translator.copyPrompt': '复制 Agent 翻译 Prompt',
  'translator.copied': '已复制！',
  'translator.importLabel': '粘贴 Agent 返回的翻译 JSON（`wavehunter-opportunity-translation/v1`）',
  'translator.importButton': '校验并应用 Agent 译文',
  'translator.importSuccess': '已通过结构与隐私校验，并在本地生效该条 Agent 译文。',
  'translator.externalUrlLabel': '外部官方投稿页链接（可选）',
  'translator.externalTextLabel': '粘贴外部英文官方投稿指南原文（切勿粘贴你的手稿正文）',
  'translator.externalCopyPrompt': '复制外部投稿页翻译 Prompt',
  'translator.externalRunByok': '用我的 Agent 翻译该外部投稿页',
  'translator.externalConfirmTitle': '发送前隐私确认（必选）',
  'translator.externalConfirmNotice':
    '勾选确认并点击发送后，下方粘贴的文本将被发送至你配置的 BYOK Agent 服务。WaveHunter 无法自动识别任意粘贴文本中是否混入个人手稿正文，请务必先核对下方待发送预览。',
  'translator.externalPreviewLabel': '即将发送的文本预览：',
  'translator.externalConfirmCheckbox':
    '我确认上方粘贴的仅为公开出版商投稿指南（而非个人手稿正文），并同意将其发送至我配置的 BYOK Agent 端点。',
  'translator.externalConfirmRequired':
    '请先检查待发送文本预览并勾选上方确认框，方可向 BYOK Agent 发起请求。',
  'translator.externalResultTitle': 'Agent 翻译与规则解读结果',
  'translator.savedCount': '已本地保存的用户 Agent 译文数：',
  'translator.clearAll': '清空全部 Agent 自定义译文',
  'translator.glossaryTitle': '文学投稿核心术语对照表（EN → 简体中文）',
  'translator.glossaryHint':
    '所有 Agent 翻译 Prompt 均自动注入此术语表，防止普通机翻误译版权归属、一稿多投、首发权等关键条款。',
};

export function translateMessage(locale: Locale, key: MessageKey): string {
  return locale === 'zh-CN' ? ZH_CN_MESSAGES[key] : EN_MESSAGES[key];
}
