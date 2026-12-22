import type { OpportunityTranslationEntry } from './types';

/**
 * Curated, publication-grade Simplified Chinese (zh-CN) literary translations for
 * all 25 real publisher records and all 8 synthetic demo fixtures.
 *
 * Design principles:
 * - Preserves canonical English publishing terms where ambiguity could harm a writer
 *   (e.g., First Serial Rights, Simultaneous Submissions, Moksha, Submittable, Shunn format).
 * - Never invents unstated facts, fees, deadlines, or rights schedules; preserves "unknown"
 *   and "disputed" caveats verbatim in Chinese.
 * - Can be overridden per opportunity by the writer's own AI Agent via the
 *   `wavehunter-opportunity-translation/v1` bridge in `src/i18n/translationBridge.ts`.
 */

const CURATED_TRANSLATOR = 'WaveHunter Curated Literary Glossary (zh-CN)';
const CURATED_DATE = '2026-12-22T00:00:00Z';

function curated(
  opportunityId: string,
  entry: Omit<
    OpportunityTranslationEntry,
    'opportunityId' | 'locale' | 'sourceKind' | 'translatorAgent' | 'translatedAt'
  >,
): OpportunityTranslationEntry {
  return {
    opportunityId,
    locale: 'zh-CN',
    sourceKind: 'curated_builtin',
    translatorAgent: CURATED_TRANSLATOR,
    translatedAt: CURATED_DATE,
    ...entry,
  };
}

export const CURATED_CATALOG_ZH: Readonly<Record<string, OpportunityTranslationEntry>> = {
  // ── 25 Real Curated Publishers ────────────────────────────────────────────
  'real-uncanny-magazine': curated('real-uncanny-magazine', {
    title: 'Uncanny Magazine — 推想小说（Speculative Fiction）',
    submissionRequirementsSummary:
      '目前全面暂停征稿。开放期间通过 Moksha 系统接收 750–10,000 词的原创未发表推想小说，需使用现代手稿格式（Modern Manuscript Format，支持 .rtf、.doc、.docx）。当前留存的官方摘录未明确提及语言要求、审稿费、完整版权细则及一稿多投政策。',
    rightsSummary:
      '完整版权条款未知；征稿指南仅说明每词 0.10 美元的稿酬包含有声书权利（Audio Rights）。',
    aiPolicySummary: '不接受任何使用人工智能或类似技术撰写的投稿。',
    evidenceExcerpts: {
      'ev-uncanny-status': 'Uncanny Magazine 目前对所有投稿均处于关闭（CLOSED）状态。',
      'ev-uncanny-rules': '接收 750–10,000 词之间的原创、未发表推想小说。',
      'ev-uncanny-ai': 'Uncanny Magazine 不接受任何使用人工智能或类似技术撰写的投稿。',
    },
  }),

  'real-apex-magazine': curated('real-apex-magazine', {
    title: 'Apex Magazine — 常规推想小说征稿',
    submissionRequirementsSummary:
      '常规小说仅在奇数月份开放投稿（12 月关闭）。通过 Moksha 系统接收 9,000 词以内的原创未发表恐怖、科幻、奇幻及滑流（Slipstream）小说。官网主页未明确说明审稿费及常规一稿多投政策。',
    rightsSummary:
      '全球首次英语发表权（First World English Rights；完整合同模板在 Moksha 外部链接中提供）。',
    aiPolicySummary: '拒收 AI 生成或 AI 辅助撰写的作品。',
    evidenceExcerpts: {
      'ev-apex-status':
        '本月投稿关闭。我们的征稿窗口仅在奇数月份开放，2 月、4 月、6 月、8 月、10 月和 12 月均关闭。',
      'ev-apex-rules': '接收 9,000 词以内的原创、未发表短篇小说。',
      'ev-apex-ai':
        '不接受 AI 生成或 AI 辅助撰写的作品。版权：全球首次英语发表权（First World English）。',
    },
  }),

  'real-beneath-ceaseless-skies': curated('real-beneath-ceaseless-skies', {
    title: 'Beneath Ceaseless Skies — 文学冒险奇幻小说',
    submissionRequirementsSummary:
      '征稿指南页面最后更新于 2023-03-15，且未明确说明当前开放/关闭状态，因此已标记为过期（stale）需人工复核。通过电子邮件提交标准手稿格式（Standard Manuscript Format）的 .doc 或 .rtf 文件；强烈倾向 15,000 词以内。',
    rightsSummary:
      '全球首次连载权、全球首次电子发表权、非独占全球有声书权、非独占全球选集重印权（含 180 天独占期）。',
    aiPolicySummary: '拒收使用 AI 应用创作或编辑的故事，包括基于 AI 的语法检查工具。',
    evidenceExcerpts: {
      'ev-bcs-updated':
        '本指南最后更新于 03/15/23：明确了关于生成式 AI 创作故事的政策。我们强烈倾向 15,000 词以下的作品。',
      'ev-bcs-policies':
        '我们接受一稿多投，但前提是必须在投稿信（Cover Letter）中明确注明。我们仅发表原创作品，且对任何由 AI 应用编辑过任何部分的故事均不感兴趣。',
    },
  }),

  'real-asimovs-science-fiction': curated('real-asimovs-science-fiction', {
    title: "Asimov's Science Fiction（阿西莫夫科幻）— 短篇小说与诗歌",
    submissionRequirementsSummary:
      '通过在线投稿系统或邮寄提交 Shunn 标准手稿格式的 .doc、.docx 或 .rtf 文件。极少购买少于 1,000 词或超过 20,000 词的小说；不接收重印稿，不接受一稿多投。未明确说明当前开放/关闭状态及审稿费。',
    rightsSummary: '为期一年的独占首次英语发表权，另加非独占存档权、翻译权与选集收录权。',
    aiPolicySummary: '不考虑任何由 AI 工具撰写、构思开发或辅助生成的投稿。',
    evidenceExcerpts: {
      'ev-asimovs-words': '我们极少购买短于 1,000 词或长于 20,000 词的小说，也不连载长篇小说。',
      'ev-asimovs-sim': '我们不发表重印稿，也不接受一稿多投。',
      'ev-asimovs-ai':
        '我们不会考虑任何由这些（AI）工具撰写、开发或辅助的投稿。购买为期一年的独占首次英语发表权。',
    },
  }),

  'real-analog-science-fiction': curated('real-analog-science-fiction', {
    title: 'Analog Science Fiction and Fact（模拟科幻与事实）— 短篇小说',
    submissionRequirementsSummary:
      '通过电子系统或邮寄提交 Shunn 格式的 .doc、.docx 或 .rtf 文件。短篇小说上限约 20,000 词；不接受一稿多投。官网未明确说明当前开放/关闭状态、审稿费及重印规则。',
    rightsSummary: '为期一年的独占首次英语发表权，另加非独占存档权、翻译权与选集收录权。',
    aiPolicySummary: '不考虑任何由 AI 工具撰写、构思开发或辅助生成的投稿。',
    evidenceExcerpts: {
      'ev-analog-words':
        '短篇小说（上限约 20,000 词），连载作品每词 6 美分（40,000–80,000 词），科普事实文章每词 9 美分。',
      'ev-analog-sim':
        '请勿一稿多投。我们不会考虑任何由这些（AI）工具撰写、开发或辅助的投稿。购买为期一年的独占首次英语发表权。',
    },
  }),

  'real-khoreo-magazine': curated('real-khoreo-magazine', {
    title: 'khōréō — 推想小说（面向移民与离散族群作家）',
    submissionRequirementsSummary:
      '最近一期公示的小说征稿周期（2026 年 11 月 1 日至 30 日）已关闭，2027 年日期尚未公布。面向移民与离散族群（Immigrant & Diaspora）作家，通过 Moksha 提交 Shunn 格式稿件（微小说 <=1,500 词；短篇小说 1,501–5,000 词）。未说明审稿费。',
    rightsSummary:
      '非独占全球首次英语数字/电子书/纸质发表权；24 个月内选集重印权；至少 36 个月的网页存档与有声书权。',
    aiPolicySummary: '不接受 AI 生成的投稿。',
    evidenceExcerpts: {
      'ev-khoreo-window': '我们下一轮小说征稿周期为 2026 年 11 月 1 日至 2026 年 11 月 30 日。',
      'ev-khoreo-rules':
        '<=1,500 词的故事请投递至微小说队列，1,501–5,000 词的故事请投递至短篇小说队列。我们不接受重印稿或 AI 生成的投稿。',
      'ev-khoreo-sim':
        '若该作品为一稿多投，请在投稿信中告知我们，并在作品被其他刊物录用后立即撤稿。',
    },
  }),

  'real-shoreline-of-infinity': curated('real-shoreline-of-infinity', {
    title: 'Shoreline of Infinity — 科幻小说',
    submissionRequirementsSummary:
      '公布了第 41 期（2027 年 6 月出版）的主题征稿，但未明确列出开放/截止日期；通过 Duosuma 提交一篇 6,000 词以内的科幻小说（.doc/.docx）。未说明审稿费、英语重印政策及 AI 政策。',
    rightsSummary:
      '全球首次英语数字、纸质及有声书发表权，含 9 个月独占期；保留过刊存档与选集收录权。',
    evidenceExcerpts: {
      'ev-shoreline-call':
        '征集 Shoreline of Infinity 第 41 期稿件，预计 2027 年 6 月出版。篇幅上限 6,000 词。',
      'ev-shoreline-sim':
        '我们接受一稿多投，但如需撤稿请立即通知我们。我们购买全球首次英语数字、纸质及有声书权，首次发表 9 个月后（权利归还作者）。',
    },
  }),

  'real-reckoning-press': curated('real-reckoning-press', {
    title: 'Reckoning — 环境正义主题短篇小说',
    submissionRequirementsSummary:
      '常规短篇小说（>1,200 词）、诗歌、非虚构与艺术投稿目前关闭，预计 2027 年 1 月重新开放（<=1,200 词的微小说特辑开放至 1 月 15 日）。永不收取审稿费；通过 Moksha 投稿。',
    rightsSummary: '官网征稿主页未列出完整合同条款（合同范本通过外部链接提供）。',
    aiPolicySummary:
      '拒收任何部分由大语言模型（LLM）应用创作或编辑的作品，包括 ChatGPT、Claude、Copilot 和 Grammarly。',
    evidenceExcerpts: {
      'ev-reckoning-status':
        '我们目前已关闭超过 1,200 词的短篇小说、诗歌、创意非虚构与艺术投稿，将于 2027 年 1 月再次开放！投稿永远免费。',
      'ev-reckoning-rules':
        '篇幅：0–15,000 词（更长作品请先写信询问）。接受一稿多投，如被他处录用请立即通知。不接受任何部分由 LLM 应用创作或编辑的作品。',
    },
  }),

  'real-the-deadlands': curated('real-the-deadlands', {
    title: 'The Deadlands — 死亡主题小说、诗歌与非虚构',
    submissionRequirementsSummary:
      '原创小说、非虚构与诗歌目前均处于关闭状态（2027 年征稿排期待公布）。小说硬性上限 5,000 词；不接受一稿多投或同期多投。当前留存摘录未提及审稿费与重印政策。',
    rightsSummary: '首次英语连载权、发表后 6 个月独占期、网页存档权及年度合集纸质出版权。',
    aiPolicySummary: '不接受任何形式的 AI 生成小说。',
    evidenceExcerpts: {
      'ev-deadlands-status':
        '小说：已关闭（Closed）。The Deadlands 接收上限 5,000 词的故事，此为硬性上限——超长作品请勿询问。无最低字数限制。',
      'ev-deadlands-policies':
        '禁止同期多投或一稿多投。我们完全不接受任何形式的 AI 生成小说。6 个月独占期 / 首次英语连载权。',
    },
  }),

  'real-one-story': curated('real-one-story', {
    title: 'One Story — 文学短篇小说',
    submissionRequirementsSummary:
      '当前开放投稿，达到收稿上限即关闭（无固定截止日）。通过 Submittable 免费在线投稿（.doc/.docx），字数要求 3,000–8,000 词；允许一稿多投，若被他刊录用须立即撤稿。',
    rightsSummary:
      '北美首次连载权（First North American Serial Rights；稿酬 500 美元 + 25 本样刊）；发表后所有权利归还作者。',
    aiPolicySummary: '不考虑在任何阶段有意、主动使用生成式 AI 工具创作的故事。',
    evidenceExcerpts: {
      'ev-onestory-status':
        '征稿开放中。我们的秋季征稿窗口现已开放，达到收稿上限后关闭。因版式限制，仅接收 3,000–8,000 词的小说。',
      'ev-onestory-fee': '作家可免费在线向 One Story 投稿。',
      'ev-onestory-policies':
        '允许一稿多投，但若被其他刊物录用请立即撤稿。One Story 不考虑在任何阶段使用生成式 AI 工具创作的故事。One Story 为北美首次连载权支付 500 美元稿酬。',
    },
  }),

  'real-ploughshares': curated('real-ploughshares', {
    title: 'Ploughshares — 常规散文/小说与诗歌',
    submissionRequirementsSummary:
      '年度审稿期为美东时间 6 月 1 日至 11 月 15 日 17:00（截至 2026 年 12 月已关闭）。在线投稿需支付 3.75 美元服务费（订阅用户免费）；常规散文/小说上限 6,500 词（秋季长篇窗口上限 15,000 词）。',
    rightsSummary:
      '征稿指南页面未列出具体连载/出版权利条款（稿酬标准：每印刷页 45 美元，最低 90 美元，最高 450 美元）。',
    aiPolicySummary: '所有写作与翻译必须为人类原创；禁止使用 AI 工具起草、生成或进行事实核查。',
    evidenceExcerpts: {
      'ev-ploughshares-window':
        '审稿期为美东时间 6 月 1 日至 11 月 15 日下午 5:00。请提交一篇 6,500 词以内的散文/小说或 3–5 页诗歌。在线投稿收取 3.75 美元服务费。',
      'ev-ploughshares-policies':
        '欢迎向其他刊物一稿多投。我们不考虑曾发表过的作品。所有写作与翻译必须由人类完成。',
    },
  }),

  'real-agni-magazine': curated('real-agni-magazine', {
    title: 'AGNI — 小说、非虚构、诗歌与翻译作品',
    submissionRequirementsSummary:
      '12 月 15 日至次年 1 月 15 日期间休刊关闭；1 月 15 日至 5 月 31 日（美东时间 23:59）重新开放。通过 Subfolio 在线投稿每次收费 3 美元（邮寄免费，且提供费用减免）；无硬性字数上限；仅收英语原文或英译作品。',
    rightsSummary:
      '全球首次连载权；版权归作者保留（稿酬：散文/小说每页 30 美元，诗歌每页 50 美元，上限 300 美元）。',
    aiPolicySummary: '不考虑全部或部分由大语言模型（LLM）生成的作品。',
    evidenceExcerpts: {
      'ev-agni-window':
        '每年开放两个审稿期——9 月 1 日至 12 月 15 日（美东时间 23:59），以及 1 月 15 日至 5 月 31 日（美东时间 23:59）。通过在线门户每次投稿收费 3 美元。',
      'ev-agni-policies':
        '欢迎一稿多投。不考虑已以英文发表过的作品。不考虑全部或部分由大语言模型生成的作品。我们购买全球首次连载权。',
    },
  }),

  'real-kenyon-review': curated('real-kenyon-review', {
    title: 'The Kenyon Review（凯尼恩评论）— 常规征稿',
    submissionRequirementsSummary:
      '2026 年常规审稿窗口（2026 年 9 月 1 日至 30 日）已关闭，2027 年日期尚未公布。无审稿费；小说与散文上限 7,500 词（微小说上限 1,000 词）。征稿指南页面未说明 AI 政策。',
    rightsSummary: '作者保留版权；征稿指南页面未详述具体连载/授权条款。',
    evidenceExcerpts: {
      'ev-kr-window':
        '投稿门户于 2026 年 9 月 1 日至 9 月 30 日开放。小说与散文（上限 7,500 词）。常规投稿不收取审稿费。',
      'ev-kr-policies':
        '允许一稿多投。不接收曾发表过的作品。作者保留在 The Kenyon Review 发表作品的版权。',
    },
  }),

  'real-american-short-fiction': curated('real-american-short-fiction', {
    title: 'American Short Fiction — 常规短篇小说征稿',
    submissionRequirementsSummary:
      '9 月至 12 月开放投稿（Submittable 显示 2027 年 1 月 1 日 22:00 截止，但未注明时区，因此精确截止时区保留为未知）。通过 Submittable 投稿需 3 美元审稿费；无固定字数限制；仅收英文稿件。',
    rightsSummary: '首次连载权（First Serial Rights）；发表后所有权利归还作者。',
    aiPolicySummary: '所有投稿必须完全由人类创作；不接受使用生成式 AI 创作或修改的作品。',
    evidenceExcerpts: {
      'ev-asf-status':
        '9 月至 12 月接收自由投稿。所有手稿必须使用英文撰写。投稿前须支付 3 美元审稿费。',
      'ev-asf-policies':
        '我们将审阅并考虑一稿多投。短篇小说必须为原创且此前未发表。所有投稿必须完全由人类创作。American Short Fiction 购买首次连载权。',
    },
  }),

  'real-electric-literature': curated('real-electric-literature', {
    title: 'Electric Literature — Recommended Reading 与 The Commuter 栏目',
    submissionRequirementsSummary:
      '常规投稿目前关闭（会员可全年投稿）。因官方 Submittable 页面对 Recommended Reading 栏目的字数上限存在自相矛盾（正文称 2,000–10,000 词，而志愿者审稿人说明称 2,000–8,000 词），本条记录已标记为存在争议（disputed）。',
    rightsSummary:
      '门户页面未列出 Recommended Reading（稿酬 300 美元）与 The Commuter（稿酬 100 美元）的具体连载/授权条款。',
    aiPolicySummary: '任何栏目均不接受使用生成式 AI 创作或修改的作品。',
    evidenceExcerpts: {
      'ev-el-status': '目前无公开征稿。Electric Literature 会员可全年投稿。',
      'ev-el-wc-a': 'Recommended Reading 发表 2,000 至 10,000 词之间的小说。',
      'ev-el-wc-b': '字数范围在 2,000 至 8,000 词之间。',
      'ev-el-policies':
        '接受一稿多投。此前以任何形式发表过的作品均不予考虑。任何栏目均不接受使用生成式 AI 创作或修改的作品。',
    },
  }),

  'real-the-sun-magazine': curated('real-the-sun-magazine', {
    title: 'The Sun Magazine — 散文、小说与诗歌',
    submissionRequirementsSummary:
      '在线表单可能因达到月度收稿上限而在月中提前关闭（每月 1 日重新开放），因此实时状态保守记为未知。通过 Submittable 在线投稿收取 2.50 美元审稿费（邮寄免费）；无正式字数限制（通常 <=7,000 词）。',
    rightsSummary: '一次性纸质与在线发表权（发表后稿酬 200 美元起）。',
    aiPolicySummary: '不接受在任何环节由 AI 创作或借助 AI 辅助生成的投稿。',
    evidenceExcerpts: {
      'ev-sun-cap':
        '我们考虑来自世界各地的英文投稿。在线投稿收取 2.50 美元审稿费以补贴运营成本；邮寄投稿免费。',
      'ev-sun-policies':
        '我们乐于审阅同时投递给其他刊物的手稿。不接受在任何流程中由 AI 创作或辅助生成的投稿。我们购买一次性纸质与在线发表权。',
    },
  }),

  'real-conjunctions': curated('real-conjunctions', {
    title: 'Conjunctions — 纸质刊号征稿',
    submissionRequirementsSummary:
      '截至 2026 年 12 月处于关闭状态；2027 年春季纸质刊（Conjunctions:87，主题 Walking）将于 2027 年 1 月 4 日开放、2 月 1 日截止（未说明时区）。Submittable 投稿费 4 美元（可申请费用减免）；无官方字数限制；未说明一稿多投政策。',
    rightsSummary: '未知——官方征稿指南页面未说明出版权利条款。',
    aiPolicySummary:
      '必须完全由人类作者撰写；仅在极少数以有意、艺术且透明的方式与 AI 互动的作品上例外（必须主动披露）。',
    evidenceExcerpts: {
      'ev-conjunctions-window':
        '2027 年春季纸质刊（Conjunctions:87, Walking）征稿将于 2027 年 1 月 4 日（周一）开放，2027 年 2 月 1 日（周一）截止。所有投稿须为英文且未曾发表。可减免 4 美元费用。',
      'ev-conjunctions-ai':
        '不得使用生成式 AI 工具撰写、起草或列提纲；仅对有意、具艺术性且透明地与工具互动的极少数作品例外。',
    },
  }),

  'real-guernica-magazine': curated('real-guernica-magazine', {
    title: 'Guernica Magazine — 常规小说征稿',
    submissionRequirementsSummary:
      '通过 Submittable 开放常规小说投稿（2,000–7,000 词；不收微小说）。接受一稿多投；仅限此前未发表作品。未说明审稿费、AI 政策及常规小说版权条款。',
    rightsSummary:
      '门户页面未说明常规小说版权条款（注：诗歌栏目注明 90 天独占纸质/数字权，此后转为非独占在线存档权）。',
    evidenceExcerpts: {
      'ev-guernica-status':
        'Guernica 正在开放征稿！本表单用于小说投稿，字数不得少于 2,000 词且不得超过 7,000 词。',
      'ev-guernica-policies': '接受一稿多投。原创作品：仅考虑此前未发表的作品。',
    },
  }),

  'real-poetry-magazine': curated('real-poetry-magazine', {
    title: 'Poetry Magazine — 常规诗歌征稿',
    submissionRequirementsSummary:
      '除每年 6 月 15 日至 9 月 15 日休刊外全年开放（Submittable 显示 2027 年 6 月 15 日 22:00 截止，未注明时区）。通过 Submittable 提交 2–6 首诗（总计不超过 10 页）；每首稿酬 500 美元。本页面未说明审稿费与版权条款。',
    rightsSummary: '未知——当前 Submittable 投稿页面未列出版权条款。',
    aiPolicySummary: '仅发表人类创作的诗歌与散文；编辑流程中不使用生成式 AI。',
    evidenceExcerpts: {
      'ev-poetry-status':
        '截止时间：2027 年 6 月 15 日（周二）22:00。每年 6 月 15 日至 9 月 15 日休刊。请按指南提交 2–6 首诗（总计不超过 10 页）。',
      'ev-poetry-policies':
        'Poetry 接受一稿多投。仅考虑此前未发表的作品。请注意，我们仅发表人类创作的诗歌与散文。',
    },
  }),

  'real-rattle': curated('real-rattle', {
    title: 'Rattle — 常规诗歌征稿',
    submissionRequirementsSummary:
      '全年开放且永久免费，通过 Submittable 匿名提交最多 4 首诗（篇幅不限）。鼓励一稿多投；曾发表作品政策为有条件允许（接受个人博客或社交媒体自发表，但不接受书籍或杂志已发表作品）。',
    rightsSummary: '首次发表权（First Rights）加非独占电子存档权；发表后其余所有权利归还作者。',
    aiPolicySummary: '不接受包含机器生成文本的作品。',
    evidenceExcerpts: {
      'ev-rattle-open': '征稿全年开放，随时欢迎，永远免费。每次最多可投递 4 首诗（或 4 页短诗）。',
      'ev-rattle-policies':
        '鼓励一稿多投。Rattle 不接受包含机器生成文本的作品。发表后所有权利归还作者，我们仅要求首次发表权。',
    },
  }),

  'real-smokelong-quarterly': curated('real-smokelong-quarterly', {
    title: 'SmokeLong Quarterly — 微小说（Flash Narratives）',
    submissionRequirementsSummary:
      '三月刊审稿窗口为 11 月 16 日至次年 2 月 15 日（未说明时区）。匿名提交 1,000 词以内的微小说；设有免费投稿窗口，其余时段收取未明确标价的小额费用（审稿费保守记为未知）。',
    rightsSummary: '6 个月独占电子发表权、无限期非独占存档权以及非独占纸质出版权。',
    aiPolicySummary: '拒收由 AI 创作、翻译或进行风格润色的作品（允许基础语法检查工具）。',
    evidenceExcerpts: {
      'ev-smokelong-window':
        '三月刊审稿期：11 月 16 日至 2 月 15 日。SmokeLong 发表 1,000 词以内的微小说。',
      'ev-smokelong-policies':
        '考虑一稿多投。我们不审阅借助 AI 创作的故事。要求 6 个月独占电子权及无限期非独占存档权。',
    },
  }),

  'real-flash-fiction-online': curated('real-flash-fiction-online', {
    title: 'Flash Fiction Online — 常规征稿',
    submissionRequirementsSummary:
      '自 2026 年 12 月 3 日起暂停常规投稿，计划于 2027 年 1 月 1 日重新开放。同时接收原创微小说（稿酬 100 美元）和重印稿（36 美元）；关闭状态的门户页面未列出字数、审稿费及一稿多投政策。',
    rightsSummary:
      '未知——门户仅链接至原创（100 美元）和重印（36 美元）外部协议（MOU），未在页面公布完整条款。',
    aiPolicySummary: '不考虑由大语言模型/AI 生成或润色的投稿。',
    evidenceExcerpts: {
      'ev-ffo-status':
        '2026/12/03 更新：常规投稿现已关闭（CLOSED），计划于 2027 年 1 月 1 日重新开放。2026 年稿酬标准为原创每篇 100 美元，重印每篇 36 美元。',
      'ev-ffo-ai': 'AI 政策：我们不考虑任何由 LLM / AI 生成或润色的投稿。',
    },
  }),

  'real-brevity-magazine': curated('real-brevity-magazine', {
    title: 'Brevity — 短篇非虚构（750 词以内）',
    submissionRequirementsSummary:
      '每年 9 月至次年 4 月开放投稿（具体截止日与时区未注明）。通过 Submittable 提交 750 词以内的微型非虚构散文（审稿费 3.00 美元）；允许一稿多投；稿酬 45 美元。',
    rightsSummary: '首次连载权及未来可能的选集出版权；发表后其余所有权利立即归还作者。',
    aiPolicySummary: '不接受在写作任何阶段由 AI 生成或 LLM 辅助的作品。',
    evidenceExcerpts: {
      'ev-brevity-open':
        '我们的“短篇非虚构”栏目在 9 月至次年 4 月开放征稿。征集 750 词以内的精炼散文。短篇非虚构（750 词及以下）费用 3.00 美元。',
      'ev-brevity-policies':
        '允许一稿多投。Brevity 不接受 AI 生成作品的投稿。录用后我们请求首次连载权，其余所有权利立即归还作者。',
    },
  }),

  'real-palette-poetry': curated('real-palette-poetry', {
    title: 'Palette Poetry — 精选诗歌（Featured Poetry）',
    submissionRequirementsSummary:
      '精选诗歌栏目全年开放且永久免费，通过 Submittable 匿名提交最多 5 首诗（总计不超过 10 页）。稿酬每首 50 美元（最高 150 美元）；仅限未发表作品；接受一稿多投。',
    rightsSummary: '发表后 3 个月内的首次发表权，期满后权利归还作者。',
    aiPolicySummary: '不考虑或审阅 AI 生成的作品；使用 AI 工具的投稿将自动拒稿。',
    evidenceExcerpts: {
      'ev-palette-open':
        '精选诗歌投稿：永久免费，全年开放。最多提交 5 首诗，总页数不超过 10 页。面向全球所有用英文写作的诗人开放。',
      'ev-palette-policies':
        '接受一稿多投。仅接受未发表作品。Palette Poetry 不考虑或审阅 AI 生成作品。发表后保留 3 个月首次发表权。',
    },
  }),

  'real-waxwing-literary-journal': curated('real-waxwing-literary-journal', {
    title: 'Waxwing Literary Journal — 12 月特辑（文本与织物 Text + Textile）',
    submissionRequirementsSummary:
      '12 月开放“文本与织物（Text + Textile）”特辑征稿（Submittable 显示 2026 年 12 月 31 日 21:00 截止但未注明时区，月度上限 300 篇）。通常发表 5,000 词以内的作品。未说明审稿费与 AI 政策；作者投稿冷却期存在 1 年与 2 年的内部表述冲突。',
    rightsSummary: '首次连载权；发表后所有权利归还作者（作品保留于在线档案）。',
    evidenceExcerpts: {
      'ev-waxwing-open':
        'Waxwing 12 月开放“文本与织物”交叉主题征稿，2026 年 12 月 31 日（周四）21:00 截止。我们通常发表 5,000 词以下的作品。',
      'ev-waxwing-policies':
        '接受并鼓励一稿多投。不考虑此前已发表的自由投稿。录用后 Waxwing 请求首次连载权，发表后所有权利归还作者。',
    },
  }),

  // ── 8 Synthetic Demo Fixtures (Clearly Labeled Fictional / Demo) ──────────
  'demo-001': curated('demo-001', {
    title: 'Marrow Point Review — 冬季小说专号（演示数据）',
    submissionRequirementsSummary:
      '演示数据：接收 7,500 词以内的小说，双倍行距，附简短投稿信。此为虚构演示条目。',
    rightsSummary: '演示摘要：该期首次连载权，发表后权利归还作者。此为虚构条款。',
    aiPolicySummary: '允许使用 AI 辅助资料检索；不接受 AI 撰写的作品。',
    evidenceExcerpts: {
      'ev-demo-001': '演示来源摘录：虚构演示期刊的常规投稿规则样本。',
    },
  }),

  'demo-002': curated('demo-002', {
    title: 'Tidewater Poetry Journal — 开放诗歌征稿（演示数据）',
    submissionRequirementsSummary:
      '演示数据：最多 6 首诗或 120 行。未说明审稿费与 AI 政策，故显示为未知。',
    rightsSummary: '演示摘要：虚构演示数据未声明版权条款，因此保守记录为未知。',
    evidenceExcerpts: {
      'ev-demo-002': '演示来源摘录：虚构诗歌期刊样本（缺少费用与 AI 条款）。',
    },
  }),

  'demo-003': curated('demo-003', {
    title: 'Northlight 年度短篇小说奖（演示数据）',
    submissionRequirementsSummary:
      '演示数据：1,500–8,000 词短篇小说，25 美元参赛费，不接受一稿多投。此为虚构赛事。',
    rightsSummary: '演示摘要：获奖作品获得虚构奖金并授予一次性选集发表权。此为虚构条款。',
    aiPolicySummary: '不允许 AI 生成内容。',
    evidenceExcerpts: {
      'ev-demo-003': '演示来源摘录：虚构短篇小说竞赛样本。',
    },
  }),

  'demo-004': curated('demo-004', {
    title: 'Harlow 选集 — 年度合集（演示数据）',
    submissionRequirementsSummary:
      '演示数据：欢迎已发表重印稿，2,000–10,000 词，截止日期已过。此为虚构选集。',
    rightsSummary: '演示摘要：为期一年的选集收录权，期满归还作者。此为虚构条款。',
    aiPolicySummary: '允许 AI 辅助草稿，但须如实披露。',
    evidenceExcerpts: {
      'ev-demo-004': '演示来源摘录：已截止的虚构重印选集样本。',
    },
  }),

  'demo-005': curated('demo-005', {
    title: 'Beacon Press Collective — 书稿征集（演示数据）',
    submissionRequirementsSummary: '演示数据：接收完整书稿。未说明字数限制与审稿费，故显示为未知。',
    rightsSummary: '演示摘要：标准图书版权协商；具体条款未公布，显示为未知。',
    aiPolicySummary: '允许在作者披露的前提下使用 AI。',
    evidenceExcerpts: {
      'ev-demo-005': '演示来源摘录：虚构出版社完整书稿样本。',
    },
  }),

  'demo-006': curated('demo-006', {
    title: 'Kestrel Flash — 微小说征稿窗口（演示数据）',
    submissionRequirementsSummary:
      '演示数据：1,000 词以内微小说，3 美元费用。目前暂停征稿，截止日期未知。此为虚构刊物。',
    rightsSummary: '演示摘要：一次性微小说发表权。此为虚构条款。',
    aiPolicySummary: '允许使用 AI 辅助编辑；投稿必须为作者原创。',
    evidenceExcerpts: {
      'ev-demo-006': '演示来源摘录：当前暂停征稿的虚构微小说刊物样本。',
    },
  }),

  'demo-007': curated('demo-007', {
    title: 'Saltgrass 文学翻译奖（演示数据）',
    submissionRequirementsSummary:
      '演示数据：文学翻译作品，1,000–6,000 词。未说明审稿费与 AI 政策，故显示为未知。此为虚构奖项。',
    rightsSummary: '演示摘要：获奖译作的奖项出版权。此为虚构条款。',
    evidenceExcerpts: {
      'ev-demo-007': '演示来源摘录：虚构文学翻译奖样本。',
    },
  }),

  'demo-008': curated('demo-008', {
    title: 'Quill and Sheet — 推想特辑（演示数据）',
    submissionRequirementsSummary:
      '演示数据：状态及绝大多数核心字段均未知，且核验状态为存在争议（disputed）。仅用于演示未知态处理机制。',
    rightsSummary: '演示摘要：未记录任何版权条款；该记录的所有信息均属未知，切勿假定。',
    evidenceExcerpts: {
      'ev-demo-008': '演示来源摘录：用于展示保守未知态处理的争议样本。',
    },
  }),
};
