/**
 * Canonical English -> Simplified Chinese Literary Publishing Glossary.
 *
 * Used both as a writer-facing reference table and injected verbatim into
 * WaveHunter's Agent Translation prompts so external / BYOK agents translate
 * high-stakes literary submission terms accurately instead of literal machine
 * mistranslation.
 */

export interface GlossaryTerm {
  readonly en: string;
  readonly zh: string;
  readonly noteEn: string;
  readonly noteZh: string;
}

export const LITERARY_TRANSLATION_GLOSSARY: readonly GlossaryTerm[] = [
  {
    en: 'First North American Serial Rights (FNASR)',
    zh: '首次北美连载权',
    noteEn: 'Right to publish the work first in North America (periodical/magazine).',
    noteZh: '指刊物享有在北美地区首次发表该作品的专有权利，而非买断全部版权。',
  },
  {
    en: 'First World English Rights',
    zh: '全球英文首发权',
    noteEn: 'Right to publish the work first in English anywhere in the world.',
    noteZh: '指刊物享有在全球范围内以英文首次发表该作品的权利。',
  },
  {
    en: 'First Serial Rights',
    zh: '首次连载权 / 首次发表权',
    noteEn: 'Right to publish the piece for the first time in a magazine or journal.',
    noteZh: '期刊首次发表权，通常出版后版权归还作者。',
  },
  {
    en: 'All rights revert to the author upon publication',
    zh: '出版后版权归还作者',
    noteEn: 'Author regains rights immediately after the issue is published.',
    noteZh: '作品一经刊出，除约定的存档权外，其余版权立即归还作者本人。',
  },
  {
    en: 'Simultaneous submissions',
    zh: '一稿多投',
    noteEn: 'Submitting the same manuscript to multiple magazines at the same time.',
    noteZh: '同一篇稿件同时投给多家刊物；允许一稿多投的刊物通常要求一旦被他刊录用须立即撤稿。',
  },
  {
    en: 'Previously published / Reprints',
    zh: '已发表作品 / 转载稿',
    noteEn: 'Includes personal blogs, Substack, social media, or self-published works.',
    noteZh: '绝大多数英文文学刊物将个人博客、公众号、社交媒体或自出版也视为“已发表”。',
  },
  {
    en: 'Reading period / Submission window',
    zh: '征稿期 / 开放投稿窗口',
    noteEn: 'Specific calendar dates or monthly caps when the journal accepts work.',
    noteZh: '刊物开放收稿的时间段；部分刊物达到月度收稿上限（monthly cap）会提前关闭。',
  },
  {
    en: 'Reading fee / Submission fee',
    zh: '审稿费 / 投稿费',
    noteEn: 'Fee charged to read a submission (often via Submittable); $0 means free.',
    noteZh: '部分刊物通过 Submittable 收取少量审稿费（常见 $2–$5），$0 表示免费投稿。',
  },
  {
    en: 'Speculative fiction (SFF)',
    zh: '推想小说（科幻 / 奇幻 / 恐怖 / 怪谈）',
    noteEn: 'Umbrella term for science fiction, fantasy, horror, and slipstream.',
    noteZh: '涵盖科幻、奇幻、恐怖、滑流（slipstream）及魔幻现实等非写实类型。',
  },
  {
    en: 'Flash fiction',
    zh: '微小说 / 闪小说',
    noteEn: 'Very short fiction, typically under 1,000 words.',
    noteZh: '通常指 1,000 英文词以内的极短篇小说。',
  },
  {
    en: 'Standard Manuscript Format (Shunn / Modern)',
    zh: '标准英文手稿格式（Shunn 格式）',
    noteEn: 'Double-spaced, 12pt serif/Times New Roman, 1-inch margins, running header.',
    noteZh: '双倍行距、12 号衬线字体、1 英寸页边距、页眉含作者姓氏/标题/页码的英文投稿排版规范。',
  },
  {
    en: 'Non-exclusive archive rights',
    zh: '非排他性在线存档权',
    noteEn: 'Allows the magazine to keep the published piece online without blocking reprints.',
    noteZh: '允许刊物长期在官网保留已发表文章，但不妨碍作者日后结集或再版。',
  },
  {
    en: 'Generative AI / AI-assisted writing',
    zh: '生成式 AI / AI 辅助写作',
    noteEn: 'Many literary magazines ban both AI-generated drafts and AI-edited prose.',
    noteZh: '许多英文文学刊物不仅禁止 AI 生成正文，也禁止使用 AI 润色或改写文本。',
  },
  {
    en: 'Stale / Needs review / Disputed',
    zh: '已过期 / 待人工复核 / 存在官方冲突',
    noteEn:
      'Conservative evidence states; WaveHunter never guesses rules when evidence is unclear.',
    noteZh: '保守核验状态：证据过期、不足或官方页面自相矛盾时，系统绝不臆测，必须人工核对原网页。',
  },
];

/**
 * Render the glossary as a compact prompt block for any external / BYOK agent.
 */
export function formatGlossaryForAgentPrompt(): string {
  return LITERARY_TRANSLATION_GLOSSARY.map((term) => `- "${term.en}" => "${term.zh}"`).join('\n');
}
